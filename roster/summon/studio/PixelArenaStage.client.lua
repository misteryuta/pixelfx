-- StarterPlayerScripts.PixelArenaStage (vfx test, 2026-11-28): the test bench for every 2.5D ability of Pixel BAS.
-- On Play it opens at once: pick a figure (searchable: era, character, form, its abilities and their state), walk with
-- WASD, cast with 1-4, or pick an ability, set a fixed direction (up, right, left, down) and press "JETZT AUSLOESEN".
-- Everything runs through the same ReplicatedStorage.PixelArena client, the same PixelArenaServer simulation and hit
-- decisions and the same baked packs as Pixel BAS. Local to this place: the floor, the camera, the player's sprite (the
-- user's own turnarounds: Itachi, Madara, Sasuke), the menu and the local recording (rewind and replay draw from it,
-- so the server never deals damage twice).
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Input = game:GetService("UserInputService")
local AssetService = game:GetService("AssetService")
local EncodingService = game:GetService("EncodingService")

local player = Players.LocalPlayer
local O = Vector3.new(0, 600, 4000) -- the stage's floor origin (far from everything else)
local PITCH = math.rad(50)
local SPP = 10.7 / 72

--@@CHARS@@

---------------------------------------------------------------- the player's sprite (the user's turnarounds)
local function imagesOk()
	return pcall(function()
		local ei = AssetService:CreateEditableImage({ Size = Vector2.new(2, 2) })
		ei:WritePixelsBuffer(Vector2.zero, Vector2.new(2, 2), buffer.create(16))
		ei:Destroy()
	end)
end
local function hexRGB(h) return tonumber(h:sub(2, 3), 16), tonumber(h:sub(4, 5), 16), tonumber(h:sub(6, 7), 16) end
local spriteCache = {}
local function charImage(name, view)
	local key = name .. "/" .. view
	if spriteCache[key] then return spriteCache[key] end
	local m = CHARS[name] and CHARS[name][view]
	if not m then return nil end
	local rle = EncodingService:Base64Decode(buffer.fromstring(m.data))
	local px = buffer.create(m.w * m.h * 4)
	local o = 0
	for i = 0, buffer.len(rle) - 2, 2 do
		local n, idx = buffer.readu8(rle, i), buffer.readu8(rle, i + 1)
		if idx > 0 then
			local r, g, b = hexRGB(m.pal[idx])
			for k = o, o + n - 1 do buffer.writeu8(px, k * 4, r); buffer.writeu8(px, k * 4 + 1, g); buffer.writeu8(px, k * 4 + 2, b); buffer.writeu8(px, k * 4 + 3, 255) end
		end
		o += n
	end
	local ei = AssetService:CreateEditableImage({ Size = Vector2.new(m.w, m.h) })
	ei:WritePixelsBuffer(Vector2.zero, Vector2.new(m.w, m.h), px)
	spriteCache[key] = { ei, m.w, m.h }
	return spriteCache[key]
end
-- which of the game's sprites a variant gets (no own figures: the others show Itachi's sprite as a stand-in, labelled)
local function spriteFor(v)
	local n = (v and v.name or ""):lower()
	if n:find("sasuke") then return "sasuke", true elseif n:find("madara") then return "madara", true elseif n:find("itachi") then return "itachi", true end
	return "itachi", false
end

---------------------------------------------------------------- style
local C = {
	bg = Color3.fromRGB(16, 18, 38), bg2 = Color3.fromRGB(28, 32, 62), btn = Color3.fromRGB(46, 52, 96), on = Color3.fromRGB(150, 82, 40),
	text = Color3.fromRGB(240, 238, 228), dim = Color3.fromRGB(150, 156, 196), ok = Color3.fromRGB(110, 220, 130), bad = Color3.fromRGB(255, 96, 86),
	warn = Color3.fromRGB(255, 200, 90), open = Color3.fromRGB(130, 134, 160), go = Color3.fromRGB(176, 52, 44),
}
local ARROWS = Font.new("rbxasset://fonts/families/BuilderSans.json", Enum.FontWeight.Bold)

local stage = nil
-- With StreamingEnabled (vfx test) the client draws BillboardGuis only near the player's own character, so the
-- character is parked, hidden and anchored, a few studs under the stage floor below the walking sprite (Pixel BAS
-- moves the character into its map the same way); it goes back where it was when the stage closes.
local function parkCharacter(at)
	local char = player.Character
	local hrp = char and char:FindFirstChild("HumanoidRootPart")
	if not hrp then return end
	if stage and not stage.park then
		stage.park = { cf = hrp.CFrame, anchored = hrp.Anchored, char = char }
		for _, d in ipairs(char:GetDescendants()) do if d:IsA("BasePart") or d:IsA("Decal") then d.LocalTransparencyModifier = 1 end end
	end
	hrp.Anchored = true
	hrp.CFrame = CFrame.new(at)
end
local function unpark()
	local k = stage and stage.park
	if not k or not k.char.Parent then return end
	local hrp = k.char:FindFirstChild("HumanoidRootPart")
	for _, d in ipairs(k.char:GetDescendants()) do if d:IsA("BasePart") or d:IsA("Decal") then d.LocalTransparencyModifier = 0 end end
	if hrp then hrp.CFrame = k.cf; hrp.Anchored = k.anchored end
end
local function open()
	if stage then return true end
	local imgOk = imagesOk()
	stage = { conns = {}, markers = {} }
	local viewer = player.PlayerGui:FindFirstChild("JutsuViewer")
	stage.viewerWas = viewer and viewer.Enabled
	if viewer then viewer.Enabled = false end
	local folder = Instance.new("Folder")
	folder.Name = "PixelArenaStage"
	folder.Parent = workspace
	stage.folder = folder
	-- the floor: sand with a faint grid every 10 studs
	local floor = Instance.new("Part")
	floor.Anchored, floor.Size, floor.Position, floor.Color, floor.Material = true, Vector3.new(420, 2, 260), O + Vector3.new(40, -1, 0), Color3.fromRGB(214, 186, 132), Enum.Material.SmoothPlastic
	floor.Parent = folder
	for i = -20, 20 do
		local l = Instance.new("Part")
		l.Anchored, l.CanCollide, l.Size, l.Color, l.Material = true, false, Vector3.new(0.25, 0.05, 260), Color3.fromRGB(196, 166, 114), Enum.Material.SmoothPlastic
		l.Position = O + Vector3.new(i * 10, 0.02, 0)
		l.Parent = folder
		if i >= -12 and i <= 12 then
			local m = l:Clone()
			m.Size, m.Position = Vector3.new(420, 0.05, 0.25), O + Vector3.new(40, 0.02, i * 10)
			m.Parent = folder
		end
	end

	---------------------------------------------------------------- the player
	local p, facing, locked = Vector2.new(0, 0), 3, false
	local anchor = Instance.new("Part")
	anchor.Name = "LabPlayer"
	anchor.Anchored, anchor.CanCollide, anchor.CanQuery, anchor.Transparency, anchor.Size = true, false, false, 1, Vector3.one
	anchor.Parent = folder
	-- named like the game's sprite: the moves find it (clones copy it, a leap lifts it)
	local bb = Instance.new("BillboardGui")
	bb.Name, bb.Adornee, bb.LightInfluence, bb.MaxDistance = "ItachiSprite", anchor, 0, 1e5
	bb.Parent = anchor
	local il = Instance.new("ImageLabel")
	il.BackgroundTransparency, il.Size, il.ResampleMode = 1, UDim2.fromScale(1, 1), Enum.ResamplerMode.Pixelated
	il.Parent = bb
	if not imgOk then
		-- pictures blocked: a plain floor ring marks the player (no figure is drawn)
		il.Visible = false
		bb.Size, bb.StudsOffsetWorldSpace = UDim2.fromScale(3, 3), Vector3.new(0, 1.6, 0)
		local ring = Instance.new("Frame")
		ring.Size, ring.BackgroundColor3, ring.BackgroundTransparency = UDim2.fromScale(1, 1), C.ok, 0.3
		ring.Parent = bb
		Instance.new("UICorner", ring).CornerRadius = UDim.new(0.5, 0)
	end
	local tag = Instance.new("BillboardGui")
	tag.Adornee, tag.LightInfluence, tag.MaxDistance, tag.Size, tag.StudsOffsetWorldSpace = anchor, 0, 1e5, UDim2.fromOffset(260, 18), Vector3.new(0, 14, 0)
	tag.Parent = anchor
	local tagL = Instance.new("TextLabel")
	tagL.BackgroundTransparency, tagL.Size, tagL.Font, tagL.TextSize, tagL.TextColor3, tagL.TextStrokeTransparency = 1, UDim2.fromScale(1, 1), Enum.Font.Arcade, 13, C.text, 0.3
	tagL.Parent = tag
	local spriteName, spriteView = nil, nil
	local function setSprite(name)
		spriteName, spriteView = name, nil
	end
	local function drawSprite()
		if not imgOk or not spriteName then return end
		local view = facing == 0 and "front" or facing == 1 and "back" or facing == 2 and "left" or "right"
		if view == spriteView then return end
		local img = charImage(spriteName, view) or charImage(spriteName, "front")
		if not img then return end
		spriteView = view
		il.ImageContent = Content.fromObject(img[1])
		bb.Size = UDim2.fromScale(img[2] * SPP, img[3] * SPP)
		bb.StudsOffsetWorldSpace = Vector3.new(0, img[3] * SPP / 2 / math.cos(PITCH), 0)
	end

	---------------------------------------------------------------- camera, messages
	local cam = workspace.CurrentCamera
	cam.CameraType = Enum.CameraType.Scriptable
	cam.FieldOfView = 30
	local shakeA, shakeT = 0, 0
	local gui = Instance.new("ScreenGui")
	gui.Name, gui.ResetOnSpawn, gui.DisplayOrder, gui.IgnoreGuiInset = "PixelArenaLab", false, 65, false
	gui.Parent = player.PlayerGui
	stage.gui = gui
	local sayL = Instance.new("TextLabel")
	sayL.Size, sayL.Position, sayL.AnchorPoint = UDim2.fromOffset(560, 28), UDim2.new(0.5, 0, 0, 8), Vector2.new(0.5, 0)
	sayL.BackgroundColor3, sayL.BackgroundTransparency, sayL.Font, sayL.TextSize, sayL.TextColor3 = C.bg, 0.15, Enum.Font.Arcade, 16, C.text
	sayL.Text = ""
	sayL.Visible = false
	sayL.Parent = gui

	---------------------------------------------------------------- the arena (same client module as Pixel BAS)
	local Arena = require(RS:WaitForChild("PixelArena"))
	local okMount, cleanup = pcall(function()
		return Arena.mount({
			folder = folder, origin = O, start = Vector2.zero, pitch = PITCH, lab = true,
			ground = function() return 0 end,
			pos = function() return p end,
			facing = function() return facing end,
			place = function(np, f) p = np; if f then facing = f end end,
			lock = function(on) locked = on end,
			say = function(text) sayL.Text = text or ""; sayL.Visible = text ~= nil and text ~= "" end,
			shake = function(a, t) shakeA, shakeT = a, t end,
		})
	end)
	if not okMount then warn("PixelArena: " .. tostring(cleanup)); sayL.Text = "PIXELARENA FEHLT: " .. tostring(cleanup); sayL.Visible = true; return true end
	stage.cleanup = cleanup
	local api = Arena.api
	local Roster, Defs = api.Roster, api.Defs

	---------------------------------------------------------------- catalog against the registry
	local errors, results = {}, {} -- errors[moveId] = text; results[variantId .. "/" .. slot][dir] = "hit" | "miss"
	local function moveOf(s) return s and (s.arena or s.summon) end
	local function slotState(v, i)
		local s = v.slots[i]
		if not s then return "none", "" end
		local id = moveOf(s)
		if not id then return "open", s.live and "nur Clip" or "offen (" .. tostring(s.status or "kein Move") .. ")" end
		local M = Defs.moves[id]
		if not M then return "missing", "fehlt in der Registry: " .. id end
		if errors[id] then return "error", errors[id] end
		if M.kind == "arena" then
			for _, L in ipairs(M.look or {}) do
				local need = L.views and { L.book .. "_side", L.book .. "_front", L.book .. "_back" } or { L.book }
				for _, b in ipairs(need) do if not api.packOk(b) then return "missing", "Bild fehlt: " .. b end end
			end
		end
		return s.summon and "summon" or "arena", ""
	end
	local STATE_C = { arena = C.ok, summon = C.ok, open = C.open, missing = C.bad, error = C.bad, none = C.open }
	local STATE_T = { arena = "2.5D", summon = "BESCHW.", open = "OFFEN", missing = "FEHLT", error = "FEHLER", none = "-" }
	Arena.onError = function(moveId, err) if moveId then errors[moveId] = "Ansicht: " .. err:sub(1, 80) end; if stage and stage.refresh then stage.refresh() end end
	Arena.onRefused = function(msg, moveId) if moveId and (msg:sub(1, 6) == "FEHLER" or msg:sub(1, 5) == "FEHLT") then errors[moveId] = msg:sub(1, 90) end; if stage and stage.refresh then stage.refresh() end end

	---------------------------------------------------------------- the menu
	local handlers, buttons = {}, {}
	local function panel(name, pos, size, anchorPt)
		local f = Instance.new("Frame")
		f.Name, f.Position, f.Size, f.AnchorPoint = name, pos, size, anchorPt or Vector2.zero
		f.BackgroundColor3, f.BackgroundTransparency, f.BorderSizePixel = C.bg, 0.08, 0
		f.Parent = gui
		local s = Instance.new("UIStroke"); s.Color, s.Thickness = Color3.fromRGB(70, 78, 140), 2; s.Parent = f
		return f
	end
	local function label(parent, text, x, y, w, h, size, color, align)
		local l = Instance.new("TextLabel")
		l.BackgroundTransparency, l.Position, l.Size = 1, UDim2.fromOffset(x, y), UDim2.fromOffset(w, h)
		l.Font, l.TextSize, l.TextColor3 = Enum.Font.Arcade, size or 13, color or C.text
		l.TextXAlignment, l.TextYAlignment, l.TextWrapped, l.Text = align or Enum.TextXAlignment.Left, Enum.TextYAlignment.Top, true, text
		l.Parent = parent
		return l
	end
	local function button(parent, name, text, x, y, w, h, fn, arrows)
		local b = Instance.new("TextButton")
		b.Name, b.Position, b.Size = name, UDim2.fromOffset(x, y), UDim2.fromOffset(w, h or 24)
		b.BackgroundColor3, b.BorderSizePixel, b.AutoButtonColor = C.btn, 0, true
		if arrows then b.FontFace, b.TextSize = ARROWS, 20 else b.Font, b.TextSize = Enum.Font.Arcade, 13 end
		b.TextColor3, b.Text = C.text, text
		b.Parent = parent
		handlers[name] = fn
		buttons[name] = b
		b.Activated:Connect(function() fn() end)
		return b
	end
	local function lit(name, on) if buttons[name] then buttons[name].BackgroundColor3 = on and C.on or C.btn end end

	-- left: the figures
	local left = panel("Figures", UDim2.fromOffset(10, 44), UDim2.new(0, 300, 1, -150))
	label(left, "FIGUR WAEHLEN", 10, 8, 280, 16, 15)
	local search = Instance.new("TextBox")
	search.Name, search.Position, search.Size = "Search", UDim2.fromOffset(10, 28), UDim2.fromOffset(280, 24)
	search.BackgroundColor3, search.BorderSizePixel, search.Font, search.TextSize, search.TextColor3 = C.bg2, 0, Enum.Font.Arcade, 13, C.text
	search.PlaceholderText, search.PlaceholderColor3, search.Text, search.ClearTextOnFocus = "SUCHE: NAME, FORM, MOVE ...", C.dim, "", false
	search.TextXAlignment = Enum.TextXAlignment.Left
	search.Parent = left
	local eraFilter, onlyBad = "all", false
	local list = Instance.new("ScrollingFrame")
	list.Name, list.Position, list.Size = "List", UDim2.fromOffset(6, 86), UDim2.new(1, -12, 1, -92)
	list.BackgroundTransparency, list.BorderSizePixel, list.ScrollBarThickness = 1, 0, 6
	list.AutomaticCanvasSize, list.CanvasSize = Enum.AutomaticSize.Y, UDim2.new()
	list.Parent = left
	local lay = Instance.new("UIListLayout"); lay.Padding = UDim.new(0, 3); lay.SortOrder = Enum.SortOrder.LayoutOrder; lay.Parent = list

	-- right: the abilities, direction, target, time
	local right = panel("Bench", UDim2.new(1, -10, 0, 44), UDim2.fromOffset(360, 560), Vector2.new(1, 0))
	-- small windows (Studio): the bench shrinks to fit the height
	local fit = Instance.new("UIScale")
	fit.Parent = right
	local function refit() local vh = workspace.CurrentCamera.ViewportSize.Y; fit.Scale = math.clamp((vh - 112) / 566, 0.6, 1) end
	refit()
	table.insert(stage.conns, workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(refit))
	local vTitle = label(right, "", 10, 8, 340, 34, 14)
	local slotRows = {}
	local selected = 1
	local recording, replay -- forward declarations (time section)

	-- bottom: what happened, the debug legend
	local bottom = panel("Info", UDim2.new(0, 320, 1, -10), UDim2.new(1, -690, 0, 96), Vector2.new(0, 1))
	bottom.ClipsDescendants = true
	local stateL = label(bottom, "", 10, 6, 900, 16, 13, C.warn)
	local logL = label(bottom, "", 10, 24, 900, 70, 12, Color3.fromRGB(196, 206, 255))
	local legend = panel("Legend", UDim2.fromOffset(320, 44), UDim2.fromOffset(360, 96))
	label(legend, "DEBUG: GRUEN = URSPRUNG  MAGENTA = HAND/BOGEN\nROT = ZIELPUNKT  BLAU = ZIELLINIE\nGELB = ECHTE TREFFERZONE  WEISS = TREFFPUNKT DES ZIELS\nORANGE + X = SERVER-TREFFER (FRAME, ZEIT)", 10, 8, 340, 84, 11, C.dim)
	legend.Visible = false

	local function variant() return api.variant() end
	local function dirName(d) if math.abs(d.X) > math.abs(d.Y) then return d.X > 0 and "rechts" or "links" end; return d.Y > 0 and "unten" or "oben" end
	local DIRS = { oben = "↑", rechts = "→", links = "←", unten = "↓" }

	local function refreshSlots()
		local v = variant()
		local spr, own = spriteFor(v)
		vTitle.Text = ("%s\n%s  |  %s"):format(v.cell, v.era == "classic" and "NARUTO CLASSIC" or "SHIPPUDEN", own and ("Sprite: " .. spr) or "Sprite: Itachi (Platzhalter)")
		for i = 1, 4 do
			local row = slotRows[i]
			local s = v.slots[i]
			local st, why = slotState(v, i)
			row.btn.Text = s and ("%d  %s"):format(i, s.name) or ("%d  -"):format(i)
			row.btn.BackgroundColor3 = (i == selected) and C.on or C.btn
			row.state.Text, row.state.TextColor3 = STATE_T[st], STATE_C[st]
			local M = s and moveOf(s) and Defs.moves[moveOf(s)]
			local mech = M and (M.stages and table.concat((function() local t = {}; for _, x in ipairs(M.stages) do table.insert(t, x.mech) end; return t end)(), " > ") or M.kind) or ""
			local res = results[v.id .. "/" .. i] or {}
			local marks = {}
			for _, k in ipairs({ "oben", "rechts", "links", "unten" }) do
				local r = res[k]
				table.insert(marks, DIRS[k] .. (r == "hit" and "T" or r == "miss" and "V" or "."))
			end
			row.info.Text = (why ~= "" and why or mech) .. "   " .. table.concat(marks, " ")
			row.info.TextColor3 = (st == "missing" or st == "error") and C.bad or C.dim
		end
	end

	local listRows = {}
	local function variantSummary(v)
		local n, bad, open = 0, 0, 0
		for i = 1, #v.slots do local st = slotState(v, i); if st == "arena" or st == "summon" then n += 1 elseif st == "missing" or st == "error" then bad += 1 else open += 1 end end
		return n, bad, open
	end
	local function refreshList()
		local q = search.Text:lower()
		for _, r in ipairs(listRows) do r:Destroy() end
		listRows = {}
		local cur = variant()
		for idx, v in ipairs(Roster.list) do
			local hay = (v.cell .. " " .. v.name .. " " .. (v.form or "") .. " " .. v.era):lower()
			for _, s in ipairs(v.slots) do hay ..= " " .. s.name:lower() end
			local n, bad, open = variantSummary(v)
			if (q == "" or hay:find(q, 1, true)) and (eraFilter == "all" or v.era == eraFilter) and (not onlyBad or bad > 0) then
				local b = Instance.new("TextButton")
				b.Name, b.LayoutOrder, b.Size = "V_" .. idx, idx, UDim2.new(1, -8, 0, 36)
				b.BackgroundColor3, b.BorderSizePixel, b.AutoButtonColor, b.Text = (v.id == cur.id) and C.on or C.bg2, 0, true, ""
				b.Parent = list
				local t1 = label(b, v.name .. "  -  " .. (v.form or ""), 6, 3, 270, 14, 12)
				t1.TextTruncate = Enum.TextTruncate.AtEnd
				t1.TextWrapped = false
				local t2 = label(b, ("%s   %d/%d BEREIT%s%s"):format(v.era == "classic" and "CLASSIC" or "SHIPPUDEN", n, #v.slots, open > 0 and ("  %d OFFEN"):format(open) or "", bad > 0 and ("  %d FEHLER"):format(bad) or ""), 6, 19, 270, 13, 11, bad > 0 and C.bad or C.dim)
				t2.TextWrapped = false
				b.Activated:Connect(function() handlers.pick(v.id) end)
				table.insert(listRows, b)
			end
		end
	end
	local function refresh() refreshSlots(); refreshList() end
	stage.refresh = refresh
	search:GetPropertyChangedSignal("Text"):Connect(refreshList)
	button(left, "era_all", "ALLE", 10, 58, 60, 22, function() eraFilter = "all"; lit("era_all", true); lit("era_classic", false); lit("era_shippuden", false); refreshList() end)
	button(left, "era_classic", "CLASSIC", 74, 58, 74, 22, function() eraFilter = "classic"; lit("era_all", false); lit("era_classic", true); lit("era_shippuden", false); refreshList() end)
	button(left, "era_shippuden", "SHIPPUDEN", 152, 58, 84, 22, function() eraFilter = "shippuden"; lit("era_all", false); lit("era_classic", false); lit("era_shippuden", true); refreshList() end)
	button(left, "only_bad", "FEHLER", 240, 58, 50, 22, function() onlyBad = not onlyBad; lit("only_bad", onlyBad); refreshList() end)
	lit("era_all", true)

	-- the target dummy for the tests: T1, at a distance in the test direction
	local showDist
	local dist, follow, mode = 30, true, "stand"
	-- a distance that suits the ability (its first reaching stage; the test target stands inside it): set on choosing
	local function suitDist(v, i)
		local s = v and v.slots[i]
		local M = s and moveOf(s) and Defs.moves[moveOf(s)]
		if not M then return 30 end
		local reach
		-- the stage that strikes (has a hit); a mist or a buff before it does not set the distance
		local stages = {}
		for _, st in ipairs(M.stages or { M }) do if st.hit or st.finish then table.insert(stages, st) end end
		if #stages == 0 then stages = M.stages or { M } end
		for _, st in ipairs(stages) do
			local x = st.mech == "shot" and (st.reach or st.range) or st.mech == "line" and ((st.len or 0) + (st.from or 0)) or (st.mech == "rush" or st.mech == "bind") and st.reachMax or st.mech == "state" and st.reach or ((st.mech == "blast" or st.mech == "zone") and st.at == "self" and st.radius) or nil
			if x then reach = x; break end
		end
		return math.clamp(math.floor(math.min(30, (M.range or 34) - 2, (reach or 99) - math.clamp((reach or 99) * 0.3, 1, 3))), 2, 30)
	end
	local function testDir()
		local k = api.dir()
		if k == "blick" then return api.dirVec() end
		return api.dirVec()
	end
	local function placeTarget()
		local d = testDir()
		api.server("tplace", "T1", p + d * dist, true)
		if mode == "walk" then api.server("targets", "T1", "walk", Vector2.new(-d.Y, d.X)) end
	end
	handlers.pick = function(id)
		api.setVariant(id)
		selected = 1
		dist = suitDist(variant(), 1)
		if showDist then showDist() end
		local spr = spriteFor(variant())
		setSprite(spr)
		local _, own = spriteFor(variant())
		tagL.Text = own and "" or "ITACHI-SPRITE ALS PLATZHALTER"
		refresh()
	end

	-- abilities
	label(right, "FAEHIGKEIT (1-4 = SOFORT IN BLICK-/TESTRICHTUNG)", 10, 44, 340, 14, 11, C.dim)
	for i = 1, 4 do
		local y = 60 + (i - 1) * 44
		local b = button(right, "slot" .. i, "", 10, y, 270, 24, function() selected = i; dist = suitDist(variant(), i); showDist(); if follow then placeTarget() end; refreshSlots() end)
		b.TextXAlignment = Enum.TextXAlignment.Left
		b.TextTruncate = Enum.TextTruncate.AtEnd
		local st = label(right, "", 286, y + 5, 70, 16, 12)
		local info = label(right, "", 14, y + 26, 340, 16, 10, C.dim)
		info.TextWrapped = false
		info.TextTruncate = Enum.TextTruncate.AtEnd
		slotRows[i] = { btn = b, state = st, info = info }
	end
	-- direction
	label(right, "TESTRICHTUNG", 10, 240, 120, 14, 11, C.dim)
	local function setDir(k)
		api.setDir(k)
		for _, x in ipairs({ "blick", "oben", "rechts", "links", "unten" }) do lit("dir_" .. x, x == k) end
		if follow and k ~= "blick" then placeTarget() end
	end
	button(right, "dir_oben", "↑", 10, 256, 44, 30, function() setDir("oben") end, true)
	button(right, "dir_rechts", "→", 58, 256, 44, 30, function() setDir("rechts") end, true)
	button(right, "dir_links", "←", 106, 256, 44, 30, function() setDir("links") end, true)
	button(right, "dir_unten", "↓", 154, 256, 44, 30, function() setDir("unten") end, true)
	button(right, "dir_blick", "BLICK", 202, 256, 60, 30, function() setDir("blick") end)
	local fire = button(right, "fire", "JETZT AUSLOESEN", 10, 292, 200, 34, function()
		if replay.on then handlers.live() end
		if follow and api.dir() ~= "blick" then placeTarget() end
		api.cast(selected)
	end)
	fire.BackgroundColor3, fire.TextSize = C.go, 16
	button(right, "again", "NOCHMAL", 214, 292, 70, 34, function() if replay.on then handlers.live() end; local l = api.last(); if l then api.cast(l.slot, l.pos, l.dir) end end)
	button(right, "abort", "ABBRUCH", 288, 292, 62, 34, function() api.server("abort") end)
	-- target
	label(right, "ZIEL", 10, 334, 60, 14, 11, C.dim)
	local function setMode(m)
		mode = m
		for _, x in ipairs({ "stand", "walk", "dodge" }) do lit("t_" .. x, x == m) end
		if m == "walk" then local d = testDir(); api.server("targets", "T1", "walk", Vector2.new(-d.Y, d.X)) else api.server("targets", "T1", m) end
	end
	button(right, "t_stand", "STEHT", 10, 350, 62, 24, function() setMode("stand") end)
	button(right, "t_walk", "QUER LAUFEND", 76, 350, 104, 24, function() setMode("walk") end)
	button(right, "t_dodge", "WEICHT AUS", 184, 350, 90, 24, function() setMode("dodge") end)
	button(right, "t_attack", "ANGRIFF", 278, 350, 72, 24, function() api.server("throw", "T1", p) end)
	local distL = label(right, "", 76, 384, 110, 16, 12)
	function showDist() distL.Text = ("ABSTAND %d"):format(dist) end
	button(right, "dist_minus", "-", 10, 380, 28, 24, function() dist = math.max(6, dist - 4); showDist(); placeTarget() end)
	button(right, "dist_plus", "+", 42, 380, 28, 24, function() dist = math.min(60, dist + 4); showDist(); placeTarget() end)
	local clickMode = false
	button(right, "t_click", "PER KLICK", 184, 380, 90, 24, function() clickMode = not clickMode; lit("t_click", clickMode) end)
	button(right, "t_follow", "FOLGT", 278, 380, 72, 24, function() follow = not follow; lit("t_follow", follow); if follow then placeTarget() end end)
	lit("t_follow", true); lit("t_stand", true); showDist()
	button(right, "selfhurt", "SELBST VERLETZT", 196, 408, 154, 22, function() api.server("ownerhp", 50) end)
	button(right, "ally", "VERBUENDETER VERLETZT", 10, 408, 182, 22, function()
		local d = testDir()
		api.server("tplace", "A1", p + Vector2.new(-d.Y, d.X) * 7 + d * 3, true)
		api.server("allyhp", 40)
	end)
	-- time (live: the server's clock; rewind and replay: the local recording)
	label(right, "ZEIT", 10, 436, 60, 14, 11, C.dim)
	local speed = 1
	local function setSpeed(s)
		speed = s
		for _, x in ipairs({ "025", "05", "1" }) do lit("spd_" .. x, (x == "025" and 0.25 or x == "05" and 0.5 or 1) == s) end
		if not replay.on then api.server("time", s) end
	end
	button(right, "pause", "PAUSE", 10, 452, 62, 24, function()
		if replay.on then replay.playing = not replay.playing else api.server("pause", not api.state:GetAttribute("Paused")) end
	end)
	button(right, "spd_025", "0.25X", 76, 452, 54, 24, function() setSpeed(0.25) end)
	button(right, "spd_05", "0.5X", 134, 452, 50, 24, function() setSpeed(0.5) end)
	button(right, "spd_1", "1X", 188, 452, 40, 24, function() setSpeed(1) end)
	lit("spd_1", true)
	button(right, "back", "< BILD", 232, 452, 58, 24, function() handlers.scrub(-1) end)
	button(right, "fwd", "BILD >", 292, 452, 58, 24, function() if replay.on then handlers.scrub(1) else api.server("frame") end end)
	button(right, "replay", "AUFNAHME ABSPIELEN", 10, 480, 170, 24, function() handlers.play() end)
	button(right, "live", "LIVE", 184, 480, 60, 24, function() handlers.live() end)
	button(right, "debug", "DEBUG", 248, 480, 102, 24, function() handlers.setDebug(not stage.debug) end)
	local reset = button(right, "reset", "TEST ZURUECKSETZEN", 10, 512, 340, 34, function() handlers.reset() end)
	reset.BackgroundColor3 = Color3.fromRGB(60, 100, 70)

	---------------------------------------------------------------- recording, rewind, replay
	recording = { frames = {}, on = false, quiet = 0 }
	replay = { on = false, playing = false, i = 1, folder = nil, t = 0 }
	local function snapshot()
		local s = api.state
		local fr = { t = s:GetAttribute("SimT") or 0, sub = {} }
		for _, sub in ipairs({ "Casts", "Targets", "Threats" }) do
			local into = {}
			local src = s:FindFirstChild(sub)
			if src then for _, f in ipairs(src:GetChildren()) do into[f.Name] = { cls = f.ClassName, a = f:GetAttributes() } end end
			fr.sub[sub] = into
		end
		return fr
	end
	local function applyFrame(fr)
		local root = replay.folder
		root:SetAttribute("SimT", fr.t)
		for sub, items in pairs(fr.sub) do
			local box = root:FindFirstChild(sub)
			for _, f in ipairs(box:GetChildren()) do if not items[f.Name] then f:Destroy() end end
			for name, it in pairs(items) do
				local f = box:FindFirstChild(name)
				if not f then f = Instance.new("Configuration"); f.Name = name; f.Parent = box end
				for k in pairs(f:GetAttributes()) do if it.a[k] == nil then f:SetAttribute(k, nil) end end
				for k, x in pairs(it.a) do if f:GetAttribute(k) ~= x then f:SetAttribute(k, x) end end
			end
		end
	end
	local saved
	local function enterReplay()
		if replay.on then return true end
		if #recording.frames < 2 then sayL.Text, sayL.Visible = "KEINE AUFNAHME: ERST EINE FAEHIGKEIT AUSLOESEN", true; task.delay(1.6, function() sayL.Visible = false end); return false end
		replay.on = true
		saved = { p = p, facing = facing }
		local root = Instance.new("Folder")
		root.Name = "PixelArenaReplay"
		for _, sub in ipairs({ "Casts", "Targets", "Threats" }) do local b = Instance.new("Folder"); b.Name = sub; b.Parent = root end
		root.Parent = folder
		replay.folder = root
		api.setSource(root)
		for k in pairs(stage.markerSeen) do stage.markerSeen[k] = nil end
		return true
	end
	handlers.live = function()
		if not replay.on then return end
		replay.on, replay.playing = false, false
		api.setSource(nil)
		task.defer(function() if replay.folder and not replay.on then replay.folder:Destroy(); replay.folder = nil end end)
		if saved then p, facing = saved.p, saved.facing end
		locked = false
		lit("live", false); lit("replay", false)
		api.server("time", speed)
	end
	handlers.scrub = function(dir)
		if not replay.on then if not enterReplay() then return end; replay.i = #recording.frames + 1 end
		replay.playing = false
		replay.i = math.clamp(replay.i + dir, 1, #recording.frames)
		applyFrame(recording.frames[replay.i])
		lit("replay", true)
	end
	handlers.play = function()
		if not enterReplay() then return end
		for _, m in ipairs(stage.markers) do m:Destroy() end
		stage.markers = {}
		for k in pairs(stage.markerSeen) do stage.markerSeen[k] = nil end
		for k in pairs(stage.near) do stage.near[k] = nil end
		replay.i, replay.playing, replay.t = 1, true, recording.frames[1].t
		applyFrame(recording.frames[1])
		lit("replay", true)
	end
	Arena.onCast = function()
		if replay.on then return end
		recording.frames, recording.on, recording.quiet = {}, true, 0
		for _, m in ipairs(stage.markers) do m:Destroy() end
		stage.markers = {}
		if stage.near then for k in pairs(stage.near) do stage.near[k] = nil end end
	end

	---------------------------------------------------------------- debug: the targets' own points, the server's hits
	stage.markerSeen = {}
	local function neon(size, shape, color, cf, alpha)
		local q = Instance.new("Part")
		q.Anchored, q.CanCollide, q.CanQuery, q.CanTouch, q.CastShadow, q.Material = true, false, false, false, false, Enum.Material.Neon
		q.Shape, q.Size, q.Color, q.CFrame, q.Transparency = shape, size, color, cf, alpha or 0.15
		q.Parent = folder
		table.insert(stage.markers, q)
		return q
	end
	local function hitMarker(contact, target, text)
		local y = 0.2
		local orange, red = Color3.fromRGB(255, 150, 40), Color3.fromRGB(255, 40, 40)
		neon(Vector3.new(0.1, 1.4, 1.4), Enum.PartType.Cylinder, orange, CFrame.new(O + Vector3.new(contact.X, y, contact.Y)) * CFrame.Angles(0, 0, math.pi / 2))
		for _, a in ipairs({ 45, -45 }) do neon(Vector3.new(2.2, 0.12, 0.3), Enum.PartType.Block, red, CFrame.new(O + Vector3.new(target.X, y + 0.05, target.Y)) * CFrame.Angles(0, math.rad(a), 0)) end
		local d = target - contact
		if d.Magnitude > 0.1 then neon(Vector3.new(0.12, 0.1, d.Magnitude), Enum.PartType.Block, orange, CFrame.lookAt(O + Vector3.new(contact.X, y, contact.Y), O + Vector3.new(target.X, y, target.Y)) * CFrame.new(0, 0, -d.Magnitude / 2)) end
		local q = neon(Vector3.one * 0.2, Enum.PartType.Block, orange, CFrame.new(O + Vector3.new(target.X, y, target.Y)), 1)
		local g = Instance.new("BillboardGui")
		g.Adornee, g.Size, g.StudsOffsetWorldSpace, g.LightInfluence, g.AlwaysOnTop = q, UDim2.fromOffset(240, 34), Vector3.new(0, 3, 0), 0, true
		g.Parent = q
		local l = Instance.new("TextLabel")
		l.BackgroundTransparency, l.Size, l.Font, l.TextSize, l.TextColor3, l.TextStrokeTransparency, l.Text = 1, UDim2.fromScale(1, 1), Enum.Font.Arcade, 12, Color3.fromRGB(255, 200, 120), 0, text
		l.Parent = g
	end
	local targetDots = {}
	local function debugTargets(src)
		for _, d in pairs(targetDots) do d.Transparency = 1 end
		if not stage.debug then return end
		for _, f in ipairs(src.Targets:GetChildren()) do
			local d = targetDots[f.Name]
			if not d then
				d = Instance.new("Part")
				d.Anchored, d.CanCollide, d.CanQuery, d.CanTouch, d.CastShadow, d.Material, d.Shape = true, false, false, false, false, Enum.Material.Neon, Enum.PartType.Cylinder
				d.Size, d.Color = Vector3.new(0.1, 0.7, 0.7), Color3.new(1, 1, 1)
				d.Parent = folder
				targetDots[f.Name] = d
			end
			if f:GetAttribute("Alive") ~= false then
				d.Transparency = 0.1
				d.CFrame = CFrame.new(O + Vector3.new(f:GetAttribute("X") or 0, 0.25, f:GetAttribute("Z") or 0)) * CFrame.Angles(0, 0, math.pi / 2)
			end
		end
	end
	-- projectiles that end without a hit: their nearest pass by each target (the arrow went by, the sprites only overlap)
	local near = {}
	stage.near = near
	local function watchMisses(src, f)
		local M = Defs.moves[f:GetAttribute("Move") or ""]
		local st = M and M.stages and M.stages[f:GetAttribute("Stage") or 1] or M
		if not (st and st.mech == "shot") then return end
		for i = 1, f:GetAttribute("NP") or 0 do
			local key = f.Name .. "/" .. i
			local s = f:GetAttribute("P" .. i .. "S")
			local pp = Vector2.new(f:GetAttribute("P" .. i .. "X") or 0, f:GetAttribute("P" .. i .. "Z") or 0)
			local n = near[key]
			if s == "fly" then
				if not n then n = { d = math.huge }; near[key] = n end
				for _, tf in ipairs(src.Targets:GetChildren()) do
					if tf:GetAttribute("Alive") ~= false and tf:GetAttribute("Ally") ~= true then
						local tp = Vector2.new(tf:GetAttribute("X") or 0, tf:GetAttribute("Z") or 0)
						local d = (tp - pp).Magnitude
						if d < n.d then n.d, n.p, n.t, n.time = d, pp, tp, f:GetAttribute("T") or 0 end
					end
				end
			elseif s == "end" and n and not n.shown then
				n.shown = true
				if n.p and n.d < 8 then hitMarker(n.p, n.t, ("KNAPP VORBEI  T=%.2fS\nABSTAND %.1f  RADIUS %.1f"):format(n.time, n.d, st.radius or 1.6)) end
			end
		end
	end
	local function watchHits(src)
		for _, f in ipairs(src.Casts:GetChildren()) do
			watchMisses(src, f)
			local key = f.Name
			local seen = stage.markerSeen[key] or 0
			local seq = f:GetAttribute("HSeq")
			if seq then
				if seq < seen then seen = 0 end
				if seq > seen then
					stage.markerSeen[key] = seq
					local c = Vector2.new(f:GetAttribute("HPX") or 0, f:GetAttribute("HPZ") or 0)
					local t = Vector2.new(f:GetAttribute("HTX") or 0, f:GetAttribute("HTZ") or 0)
					hitMarker(c, t, ("TREFFER %d  T=%.2fS  %s\nABSTAND %.1f"):format(seq, f:GetAttribute("HST") or 0, tostring(f:GetAttribute("HPh") or ""), (t - c).Magnitude))
				end
			else
				-- the summons: the hit time and the names (the target's place then)
				local ht = f:GetAttribute("HitT")
				if ht and stage.markerSeen[key] ~= ht then
					stage.markerSeen[key] = ht
					for _, name in ipairs(string.split(f:GetAttribute("HitName") or "", "+")) do
						local tf = src.Targets:FindFirstChild(name)
						if tf then local t = Vector2.new(tf:GetAttribute("X") or 0, tf:GetAttribute("Z") or 0); hitMarker(t, t, ("TREFFER  T=%.2fS  %s"):format(ht, tostring(f:GetAttribute("Phase") or ""))) end
					end
				end
			end
		end
	end
	handlers.setDebug = function(on)
		stage.debug = on
		api.setDebug(on)
		legend.Visible = on
		lit("debug", on)
		for _, m in ipairs(stage.markers) do m.LocalTransparencyModifier = on and 0 or 1 end
	end

	---------------------------------------------------------------- reset
	handlers.reset = function()
		handlers.live()
		api.server("labreset")
		p, facing, locked = Vector2.new(0, 0), 3, false
		for _, m in ipairs(stage.markers) do m:Destroy() end
		stage.markers = {}
		recording.frames = {}
		setSpeed(1)
		task.delay(0.15, function()
			if not stage then return end
			-- only T1 is the test target (the others would catch area moves); its mode and place as set
			api.server("targets", "T2", "remove"); api.server("targets", "T3", "remove")
			setMode(mode)
			placeTarget()
		end)
	end

	---------------------------------------------------------------- input: walk, click to place the target
	table.insert(stage.conns, Input.InputBegan:Connect(function(input, processed)
		if processed then return end
		if clickMode and input.UserInputType == Enum.UserInputType.MouseButton1 then
			local ray = cam:ViewportPointToRay(input.Position.X, input.Position.Y)
			if math.abs(ray.Direction.Y) > 1e-3 then
				local k = (O.Y - ray.Origin.Y) / ray.Direction.Y
				local hit = ray.Origin + ray.Direction * k
				local m = Vector2.new(hit.X - O.X, hit.Z - O.Z)
				api.server("tplace", "T1", m, true)
				dist = math.floor((m - p).Magnitude + 0.5); showDist()
				if mode == "walk" then local d = (m - p).Unit; api.server("targets", "T1", "walk", Vector2.new(-d.Y, d.X)) end
			end
		end
	end))

	local lastLog = ""
	table.insert(stage.conns, RunService.RenderStepped:Connect(function(dt)
		if not locked and not replay.on and not Input:GetFocusedTextBox() then
			local mv = Vector2.zero
			if Input:IsKeyDown(Enum.KeyCode.D) then mv += Vector2.new(1, 0) end
			if Input:IsKeyDown(Enum.KeyCode.A) then mv -= Vector2.new(1, 0) end
			if Input:IsKeyDown(Enum.KeyCode.S) then mv += Vector2.new(0, 1) end
			if Input:IsKeyDown(Enum.KeyCode.W) then mv -= Vector2.new(0, 1) end
			if mv.Magnitude > 0 then
				p += mv.Unit * 14 * dt
				if math.abs(mv.X) > 0 then facing = mv.X > 0 and 3 or 2 else facing = mv.Y > 0 and 0 or 1 end
			end
		end
		drawSprite()
		local feet = O + Vector3.new(p.X, 0, p.Y)
		anchor.Position = feet
		shakeT = math.max(0, shakeT - dt)
		local s = shakeT > 0 and Vector3.new(math.random() - 0.5, math.random() - 0.5, 0) * shakeA * 0.4 or Vector3.zero
		if cam.CameraType ~= Enum.CameraType.Scriptable then cam.CameraType = Enum.CameraType.Scriptable end
		-- the camera frames the figure and the test target together (the middle between them), so both stay in view
		local look = feet
		local t1 = api.state:FindFirstChild("Targets") and api.state.Targets:FindFirstChild("T1")
		if t1 and t1:GetAttribute("Alive") ~= false then
			local tp = O + Vector3.new(t1:GetAttribute("X") or 0, 0, t1:GetAttribute("Z") or 0)
			if (tp - feet).Magnitude < 45 then look = feet:Lerp(tp, 0.5) end
		end
		stage.camLook = stage.camLook and stage.camLook:Lerp(look, math.min(1, dt * 6)) or look
		local fc = stage.camLook
		cam.CFrame = CFrame.lookAt(fc + Vector3.new(0, 96.5, 73) + s, fc + Vector3.new(0, 4, 0) + s)
		if not stage.park or stage.park.char ~= player.Character then stage.park = nil end
		parkCharacter(feet - Vector3.new(0, 8, 0))
		-- recording (live only): one frame per server step while something runs, and a second after
		local live = api.state
		if not replay.on and recording.on then
			local t = live:GetAttribute("SimT") or 0
			local last = recording.frames[#recording.frames]
			if not last or last.t ~= t then
				table.insert(recording.frames, snapshot())
				if #recording.frames > 1200 then table.remove(recording.frames, 1) end
				if #live.Casts:GetChildren() == 0 then recording.quiet += (last and t - last.t or 0) else recording.quiet = 0 end
				if recording.quiet > 1 then recording.on = false end
			end
		end
		-- the results of this player's casts (per figure, slot, direction) for the ability list
		for _, f in ipairs(live.Casts:GetChildren()) do
			local c = stage.casts and stage.casts[f]
			if c then c.res = f:GetAttribute("Result") or c.res end
		end
		if stage.casts then
			for f, c in pairs(stage.casts) do
				if not f.Parent then
					stage.casts[f] = nil
					local key = c.vid .. "/" .. c.slot
					results[key] = results[key] or {}
					results[key][c.dir] = (c.res == "hit") and "hit" or "miss"
					refreshSlots()
				end
			end
		end
		-- replay
		if replay.on and replay.playing then
			replay.t += dt * speed
			local frs = recording.frames
			while replay.i < #frs and frs[replay.i + 1].t <= replay.t do replay.i += 1 end
			applyFrame(frs[replay.i])
			if replay.i >= #frs then replay.playing = false end
		end
		local src = api.source()
		debugTargets(src)
		watchHits(src)
		for _, m in ipairs(stage.markers) do m.LocalTransparencyModifier = stage.debug and 0 or 1 end
		-- the status line
		local paused = live:GetAttribute("Paused")
		if replay.on then
			local fr = recording.frames[replay.i]
			stateL.Text = ("AUFNAHME  BILD %d/%d  T=%.2fS  %s  (KEIN SERVER-SCHADEN)"):format(replay.i, #recording.frames, fr and fr.t or 0, replay.playing and ("SPIELT " .. speed .. "X") or "STEHT")
		else
			stateL.Text = ("LIVE  %s  T=%.2fS  ZEIT %sX  |  RICHTUNG %s  |  ZIEL %s, ABSTAND %d%s"):format(paused and "PAUSIERT" or "LAEUFT", live:GetAttribute("SimT") or 0, tostring(live:GetAttribute("TimeScale") or 1), api.dir():upper(), mode == "walk" and "QUER" or mode == "dodge" and "WEICHT AUS" or "STEHT", dist, imgOk and "" or "  |  BILDER GESPERRT (EDITABLEIMAGE)")
		end
		local lg = table.concat(api.log(), "\n")
		if lg ~= lastLog then lastLog = lg; logL.Text = lg end
	end))
	-- this player's casts: which figure, slot and direction (for the results in the list)
	stage.casts = {}
	local onCast0 = Arena.onCast
	Arena.onCast = function(f, id)
		onCast0(f, id)
		local l = api.last()
		if l and f then stage.casts[f] = { vid = variant().id, slot = l.slot, dir = dirName(l.dir) } end
	end

	-- start: Sasuke (Kage Summit) if there, the targets set, debug on when pictures are blocked
	local first = Roster.byId["shippuden/sasuke-uchiha-mangekyo-sharingan-kage-summit"] and "shippuden/sasuke-uchiha-mangekyo-sharingan-kage-summit" or Roster.list[1].id
	handlers.pick(first)
	setDir("rechts")
	handlers.reset()
	if not imgOk then
		handlers.setDebug(true)
		sayL.Text, sayL.Visible = "BILDER GESPERRT: GAME SETTINGS > SECURITY > EDITABLEIMAGE ERLAUBEN. LOGIK + DEBUG LAUFEN.", true
		task.delay(8, function() if stage then sayL.Visible = false end end)
	end

	-- test hook (Studio): the same handlers as the menu's buttons
	local hook = Instance.new("BindableFunction")
	hook.Name = "LabTest"
	hook.Parent = gui
	hook.OnInvoke = function(op, a, b)
		if op == "press" then local h = handlers[a]; assert(h, "no button " .. tostring(a)); h(b); return true
		elseif op == "search" then search.Text = a or ""; refreshList(); return #listRows
		elseif op == "rows" then local t = {}; for _, r in ipairs(listRows) do table.insert(t, r.Name) end; return t
		elseif op == "slot" then selected = a; refreshSlots(); return selected
		elseif op == "status" then
			local v = variant()
			local out = {}
			for i = 1, #v.slots do local st, why = slotState(v, i); out[i] = st .. (why ~= "" and (": " .. why) or "") end
			return { variant = v.id, slots = out, dir = api.dir(), mode = mode, dist = dist, replay = replay.on, frames = #recording.frames, frame = replay.i, debug = stage.debug, markers = #stage.markers, pos = p, facing = facing, log = api.log()[1] }
		elseif op == "results" then return results
		elseif op == "errors" then return errors
		elseif op == "catalog" then
			local n, by = 0, {}
			for _, v in ipairs(Roster.list) do for i = 1, #v.slots do n += 1; local st, why = slotState(v, i); by[st] = (by[st] or 0) + 1; if st == "missing" or st == "error" then by["list_" .. v.id .. "/" .. i] = why end end end
			local used = {}
			for _, v in ipairs(Roster.list) do for _, s in ipairs(v.slots) do local id = moveOf(s); if id then used[id] = true end end end
			local unused = {}
			for id in pairs(Defs.moves) do if not used[id] then table.insert(unused, id) end end
			by.slots, by.unused = n, unused
			return by
		end
	end
	return true
end

local function close()
	if not stage then return end
	for _, c in ipairs(stage.conns) do c:Disconnect() end
	if stage.cleanup then pcall(stage.cleanup) end
	unpark()
	stage.folder:Destroy()
	if stage.gui then stage.gui:Destroy() end
	local viewer = player.PlayerGui:FindFirstChild("JutsuViewer")
	if viewer and stage.viewerWas ~= nil then viewer.Enabled = stage.viewerWas end
	workspace.CurrentCamera.CameraType = Enum.CameraType.Custom
	stage = nil
end

local gui = Instance.new("ScreenGui")
gui.Name, gui.ResetOnSpawn, gui.DisplayOrder = "PixelArenaStageButton", false, 70
local b = Instance.new("TextButton")
b.Size, b.Position, b.AnchorPoint = UDim2.fromOffset(180, 26), UDim2.new(0, 10, 0, 10), Vector2.new(0, 0)
b.BackgroundColor3, b.TextColor3, b.Font, b.TextSize, b.Text = Color3.fromRGB(120, 70, 40), Color3.new(1, 1, 1), Enum.Font.Arcade, 14, "ZUM JUTSU-VIEWER"
b.Parent = gui
b.Activated:Connect(function() if stage then close(); b.Text = "2.5D-TESTPLATZ" else open(); b.Text = "ZUM JUTSU-VIEWER" end end)
gui.Parent = player:WaitForChild("PlayerGui")
local hook = Instance.new("BindableFunction")
hook.Name = "StageTest"
hook.Parent = gui
hook.OnInvoke = function(op) if op == "open" then open(); b.Text = "ZUM JUTSU-VIEWER" elseif op == "close" then close(); b.Text = "2.5D-TESTPLATZ" end; return stage ~= nil end
-- Play opens the test bench at once
task.defer(function() if not stage then open() end end)
