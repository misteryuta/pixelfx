-- ServerScriptService.PixelArenaServer (2026-11-26): the server side of the summon moves. A client asks to cast a
-- move from its variant's slot (where it stands on the stage and which way it faces); the server checks the slot,
-- the cooldown and that nothing of that player's is still running, then runs the move in its own simulation
-- (PixelArena.Sim) and decides what is hit. The training panel's time controls (pause, slow motion, single frame)
-- and the target tests (walk, dodge, remove, reset) are honoured in Studio and for the place's owner only.
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Players = game:GetService("Players")

local Arena = RS:WaitForChild("PixelArena")
local Defs = require(Arena:WaitForChild("Defs"))
local Roster = require(Arena:WaitForChild("Roster"))
local Sim = require(Arena:WaitForChild("Sim"))

local state = RS:FindFirstChild("PixelArenaState") or Instance.new("Folder")
state.Name = "PixelArenaState"
state.Parent = RS
local remote = RS:FindFirstChild("PixelArenaRemote") or Instance.new("RemoteEvent")
remote.Name = "PixelArenaRemote"
remote.Parent = RS

local sim = Sim.new(state, Defs)
local cooldown = {} -- [userId][moveId] = sim time when ready
local log = {}

local function tester(player)
	return RunService:IsStudio() or player.UserId == game.CreatorId
end
-- the slot's move as the roster has it (variant id + slot number -> summon id)
local function slotMove(variantId, slot)
	local v = Roster.byId[variantId]
	local s = v and v.slots[slot]
	return s and (s.summon or s.arena) or nil
end

remote.OnServerEvent:Connect(function(player, op, a, b, c, d)
	if op == "cast" then
		-- a = variant id, b = slot, c = Vector2 position on the stage, d = Vector2 direction
		local moveId = slotMove(a, b)
		if not moveId or typeof(c) ~= "Vector2" or typeof(d) ~= "Vector2" or d.Magnitude < 0.5 then
			remote:FireClient(player, "refused", "Slot " .. tostring(b) .. " hat keine Live-Beschwörung")
			return
		end
		local M = Defs.moves[moveId]
		if not M then remote:FireClient(player, "refused", "FEHLT: " .. moveId .. " nicht in Defs", moveId); return end
		cooldown[player.UserId] = cooldown[player.UserId] or {}
		local ready = cooldown[player.UserId][moveId] or 0
		if sim:busy(player.UserId) then remote:FireClient(player, "refused", "läuft noch"); return end
		if sim.t < ready then remote:FireClient(player, "refused", ("Abklingzeit %.1f s"):format(ready - sim.t)); return end
		cooldown[player.UserId][moveId] = sim.t + M.cooldown
		-- a move that fails on the server is reported (the test bench marks the slot as broken instead of hiding it)
		local ok, cast = pcall(sim.cast, sim, player.UserId, moveId, c, d.Unit)
		if not ok or not cast then
			cooldown[player.UserId][moveId] = nil
			warn("PixelArena cast " .. tostring(moveId) .. ": " .. tostring(cast))
			remote:FireClient(player, "refused", "FEHLER: " .. tostring(cast), moveId)
			return
		end
		remote:FireClient(player, "cast", cast.id, M.lock)
	elseif op == "abort" then
		sim:abort(player.UserId)
	elseif op == "respawn" then
		sim:abort(player.UserId)
		if sim.resetOwner then sim:resetOwner(player.UserId) end
		cooldown[player.UserId] = {}
	elseif tester(player) then
		if op == "time" then state:SetAttribute("TimeScale", math.clamp(tonumber(a) or 1, 0.05, 4)); state:SetAttribute("Paused", false)
		elseif op == "pause" then state:SetAttribute("Paused", a == true)
		elseif op == "frame" then state:SetAttribute("Paused", true); sim:step(0, 1 / 20)
		elseif op == "targets" then sim:setTargetMode(a, b, c)
		elseif op == "tplace" then sim:placeTarget(a, b, c == true)
		-- the test bench: everything back (targets, health, cooldowns, time, thrown weapons, this player's casts)
		elseif op == "labreset" then sim:abort(player.UserId); if sim.resetOwner then sim:resetOwner(player.UserId) end; cooldown[player.UserId] = {}; sim:labReset()
		elseif op == "allyhp" then for _, t in pairs(sim.targets) do if t.ally then t.hp = math.clamp(tonumber(a) or 40, 1, 100); sim:writeTarget(t) end end
		elseif op == "throw" then sim:throw(sim.targets[a], b)
		-- a second caster on the training ground (several casts at once): owner -1, a variant slot at a place
		elseif op == "ghostcast" then local mid = slotMove(a, b); if mid and typeof(c) == "Vector2" and typeof(d) == "Vector2" then sim:cast(-1, mid, c, d.Unit) end
		elseif op == "ownerhp" and sim.owner then local o = sim:owner(player.UserId); o.hp = math.clamp(tonumber(a) or 100, 0, 100); sim:writeOwner(o)
		elseif op == "cooldowns" then cooldown[player.UserId] = {} end
	end
end)
Players.PlayerRemoving:Connect(function(p) sim:abort(p.UserId); cooldown[p.UserId] = nil end)
RunService.Heartbeat:Connect(function(dt) sim:step(dt) end)
