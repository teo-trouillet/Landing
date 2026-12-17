local js = require("js")
local window = js.global
local document = window.document
document.title = document:querySelector("header .left").textContent

-- Durée de l'amortissement en millisecondes.
-- Une valeur plus élevée donne un défilement plus souple.
local smoothing = 120
local reducedMotion = window:matchMedia("(prefers-reduced-motion: reduce)")
local frame, target, previousTime = nil, 0, nil
local savedScrollBehavior = nil

local function maximum()
    return math.max(0, document.scrollingElement.scrollHeight - window.innerHeight)
end

local function clamp(value)
    return math.max(0, math.min(maximum(), value))
end

local function stop()
    if frame then window:cancelAnimationFrame(frame) end
    frame, previousTime = nil, nil
    if savedScrollBehavior ~= nil then
        document.documentElement.style.scrollBehavior = savedScrollBehavior
        savedScrollBehavior = nil
    end
end

local animate
animate = function(_, timestamp)
    local elapsed = previousTime and math.min(timestamp - previousTime, 64) or 16.67
    previousTime = timestamp
    target = clamp(target)
    local current = window.scrollY
    local distance = target - current

    if math.abs(distance) < 1 then
        window:scrollTo(window.scrollX, target)
        stop()
        return
    end

    local nextPosition = current + distance * (1 - math.exp(-elapsed / smoothing))
    window:scrollTo(window.scrollX, nextPosition)
    -- Évite une boucle sans fin si le navigateur arrondit la position.
    if math.abs(window.scrollY - current) < 0.1 then
        window:scrollTo(window.scrollX, target)
        stop()
        return
    end
    frame = window:requestAnimationFrame(animate)
end

-- Laisse les zones défilantes internes gérer leur propre molette.
local function hasScrollableParent(element)
    while element and element ~= js.null and element ~= document.body do
        if element.nodeType == 1 then
            local overflow = window:getComputedStyle(element).overflowY
            if (overflow == "auto" or overflow == "scroll")
                and element.scrollHeight > element.clientHeight then
                return true
            end
        end
        element = element.parentElement
    end
    return false
end

local options = js.new(window.Object)
options.passive = false
window:addEventListener("wheel", function(_, event)
    if reducedMotion.matches or event.ctrlKey or event.metaKey or event.shiftKey
        or not event.cancelable or event.defaultPrevented
        or math.abs(event.deltaX) > math.abs(event.deltaY)
        or hasScrollableParent(event.target) then
        stop()
        return
    end

    local delta = event.deltaY
    if event.deltaMode == 1 then delta = delta * 16 end
    if event.deltaMode == 2 then delta = delta * window.innerHeight end
    if delta == 0 or maximum() == 0 then return end

    event:preventDefault()
    if not frame then target = window.scrollY end
    target = clamp(target + delta)
    if not frame then
        savedScrollBehavior = document.documentElement.style.scrollBehavior
        document.documentElement.style.scrollBehavior = "auto"
        frame = window:requestAnimationFrame(animate)
    end
end, options)

-- Le tactile, le clavier et les clics interrompent l'animation.
window:addEventListener("touchstart", stop)
window:addEventListener("pointerdown", stop)
window:addEventListener("keydown", function(_, event)
    local keys = {
        ArrowUp = true, ArrowDown = true, PageUp = true,
        PageDown = true, Home = true, End = true, [" "] = true
    }
    if keys[event.key] then stop() end
end)
window:addEventListener("hashchange", stop)
window:addEventListener("resize", stop)
reducedMotion:addEventListener("change", stop)
