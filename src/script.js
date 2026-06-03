import './style.css'
import * as THREE from 'three'
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js'
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import typefaceFont from 'three/examples/fonts/helvetiker_regular.typeface.json'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

// Audio will be initialized after camera is created

// ============================================================
// CANVAS & SCENE
// ============================================================
const canvas = document.querySelector('canvas.webgl')
const scene  = new THREE.Scene()
const font   = new FontLoader().parse(typefaceFont)

const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
const isLowEnd = isMobile && (navigator.hardwareConcurrency <= 4 || (navigator.deviceMemory !== undefined && navigator.deviceMemory <= 2))

// ============================================================
// WELCOME GATE
// ============================================================
let isWelcomeOpen = true
let selectedEmoji = '🚴‍♂️'
let selectedChar  = 'boy'

const welcomeOverlay   = document.getElementById('welcomeOverlay')
const visitorNameInput = document.getElementById('visitorName')
const startExploreBtn  = document.getElementById('startExploreBtn')

document.querySelectorAll('.emoji-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.emoji-btn').forEach(b => b.classList.remove('selected'))
        btn.classList.add('selected')
        selectedEmoji = btn.textContent.trim()
    })
})

document.querySelectorAll('.char-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.char-btn').forEach(b => b.classList.remove('selected'))
        btn.classList.add('selected')
        selectedChar = btn.dataset.char
    })
})

startExploreBtn.addEventListener('click', () => {
    const visitorName = visitorNameInput.value.trim() || 'Explorer'
    redrawPlayerNametag(visitorName, selectedEmoji)
    loadCharacter(selectedChar)
    welcomeOverlay.classList.add('hidden')
    isWelcomeOpen = false
    startMusic()
})

visitorNameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') startExploreBtn.click()
})

// ============================================================
// DAY / NIGHT CONFIG
// ============================================================
let isNightMode = false

const dayColors = {
    bg: new THREE.Color(0x87CEEB), ambient: new THREE.Color(0xffffff),
    ambientInt: 0.6, dir: new THREE.Color(0xffffff), dirInt: 0.8, lampInt: 0.0
}
const nightColors = {
    bg: new THREE.Color(0x050518), ambient: new THREE.Color(0x1a1a3a),
    ambientInt: 0.2, dir: new THREE.Color(0x334466), dirInt: 0.3, lampInt: 1.5
}

scene.background = dayColors.bg.clone()
scene.fog = new THREE.FogExp2(dayColors.bg, isMobile ? 0.022 : 0.015)

// ============================================================
// LIGHTS
// ============================================================
const ambientLight = new THREE.AmbientLight(dayColors.ambient, dayColors.ambientInt)
scene.add(ambientLight)

const directionalLight = new THREE.DirectionalLight(dayColors.dir, dayColors.dirInt)
directionalLight.position.set(100, 150, 50)
directionalLight.castShadow = !isLowEnd
directionalLight.shadow.mapSize.set(isLowEnd ? 256 : 512, isLowEnd ? 256 : 512)
directionalLight.shadow.camera.near   = 0.5
directionalLight.shadow.camera.far    = 400
directionalLight.shadow.camera.left   = -100
directionalLight.shadow.camera.right  = 100
directionalLight.shadow.camera.top    = 100
directionalLight.shadow.camera.bottom = -100
directionalLight.shadow.radius = 1
directionalLight.shadow.bias   = 0.001
scene.add(directionalLight)

// ============================================================
// MATERIALS
// ============================================================
const roadMaterial      = new THREE.MeshStandardMaterial({ color: 0x666666, roughness: 0.95 })
const whiteLineMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })
const waterMaterial     = new THREE.MeshStandardMaterial({
    color: 0x0088ff, transparent: true, opacity: 0.85,
    roughness: 0.3, metalness: 0.4, side: THREE.DoubleSide
})
const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x228B22, roughness: 1.0 })

// ============================================================
// WORLD GEOMETRY
// ============================================================
const canalRadius = 30
const roadInner   = canalRadius + 5
const roadOuter   = roadInner + 15
const ringSegs    = isLowEnd ? 24 : (isMobile ? 32 : 64)

const canalGeometry = new THREE.PlaneGeometry(canalRadius * 2, canalRadius * 2, isLowEnd ? 24 : (isMobile ? 32 : 40), isLowEnd ? 24 : (isMobile ? 32 : 40))
const canal = new THREE.Mesh(canalGeometry, waterMaterial)
canal.rotation.x = -Math.PI / 2
canal.position.y = -0.3
canal.receiveShadow = !isLowEnd
scene.add(canal)

function makeRing(inner, outer, mat, y = 0) {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, ringSegs), mat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = y
    mesh.receiveShadow = !isLowEnd
    scene.add(mesh)
    return mesh
}

makeRing(canalRadius - 1, roadInner, groundMaterial, -0.1)
makeRing(roadInner, roadOuter, roadMaterial)
makeRing(roadOuter, roadOuter + 200, groundMaterial)

const centerRadius = (roadInner + roadOuter) / 2
const whiteLine = new THREE.Mesh(new THREE.RingGeometry(centerRadius - 0.15, centerRadius + 0.15, ringSegs), whiteLineMaterial)
whiteLine.rotation.x = -Math.PI / 2
whiteLine.position.y = 0.02
scene.add(whiteLine)

const treeColliders = []

// ============================================================
// LAMPPOSTS
// ============================================================
const lampsDynamic  = []
const lamppostGroup = new THREE.Group()
const lampGeo       = new THREE.CylinderGeometry(0.15, 0.25, 6, 6)
const lampPostMat   = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.8, roughness: 0.3 })
const lampBulbGeo   = new THREE.SphereGeometry(0.5, 6, 6)

function createLamppost(x, z) {
    const post    = new THREE.Group()
    const pole    = new THREE.Mesh(lampGeo, lampPostMat)
    pole.position.y = 3
    pole.castShadow = !isLowEnd

    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffcc44, emissive: 0xffcc44, emissiveIntensity: 0.0 })
    const bulb    = new THREE.Mesh(lampBulbGeo, bulbMat)
    bulb.position.y = 6.0

    let pLight
    if (isLowEnd) {
        pLight = { intensity: 0 }
    } else {
        pLight = new THREE.PointLight(0xffaa22, 0.0, 20)
        pLight.position.y = 6.0
        post.add(pLight)
    }

    post.add(pole, bulb)
    post.position.set(x, 0, z)
    lamppostGroup.add(post)
    lampsDynamic.push({ light: pLight, material: bulbMat })
    treeColliders.push({ x, z, radius: 0.4 })
}

for (let a = 0; a < Math.PI * 2; a += Math.PI / 7) {
    createLamppost(Math.cos(a) * (roadInner - 1.5), Math.sin(a) * (roadInner - 1.5))
    const outerA = a + Math.PI / 14
    createLamppost(Math.cos(outerA) * (roadOuter + 1.5), Math.sin(outerA) * (roadOuter + 1.5))
}
scene.add(lamppostGroup)

// ============================================================
// TEXTURE HELPERS (cached)
// ============================================================
const textureCache = {}

function getCachedTexture(key, factory) {
    if (!textureCache[key]) textureCache[key] = factory()
    return textureCache[key]
}

function createBrickTexture() {
    return getCachedTexture('brick', () => {
        const c = document.createElement('canvas'); c.width = 256; c.height = 256
        const ctx = c.getContext('2d')
        ctx.fillStyle = '#883322'; ctx.fillRect(0, 0, 256, 256)
        ctx.strokeStyle = '#441111'; ctx.lineWidth = 4
        for (let y = 0; y < 256; y += 32) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke()
            const offset = (y / 32) % 2 === 0 ? 0 : 32
            for (let x = offset; x < 256; x += 64) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 32); ctx.stroke() }
        }
        const tex = new THREE.CanvasTexture(c)
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 2)
        return tex
    })
}

function createEduTexture() {
    return getCachedTexture('edu', () => {
        const c = document.createElement('canvas'); c.width = 256; c.height = 256
        const ctx = c.getContext('2d')
        ctx.fillStyle = '#8899aa'; ctx.fillRect(0, 0, 256, 256); ctx.fillStyle = '#223344'
        for (let x = 16; x < 256; x += 40)
            for (let y = 16; y < 256; y += 40) {
                ctx.fillRect(x, y, 24, 32)
                if (Math.random() > 0.8) { ctx.fillStyle = '#ffeebb'; ctx.fillRect(x, y, 24, 32); ctx.fillStyle = '#223344' }
            }
        const tex = new THREE.CanvasTexture(c)
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 1)
        return tex
    })
}

function createWorkTexture() {
    return getCachedTexture('work', () => {
        const c = document.createElement('canvas'); c.width = 256; c.height = 256
        const ctx = c.getContext('2d')
        ctx.fillStyle = '#222222'; ctx.fillRect(0, 0, 256, 256)
        ctx.fillStyle = '#8899aa'
        for (let x = 10; x < 256; x += 30) ctx.fillRect(x, 0, 15, 256)
        const tex = new THREE.CanvasTexture(c)
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 2)
        return tex
    })
}

function createPhoneWindowTexture() {
    return getCachedTexture('phone', () => {
        const c = document.createElement('canvas'); c.width = 128; c.height = 256
        const ctx = c.getContext('2d')
        ctx.fillStyle = 'rgba(100,150,255,0.4)'; ctx.fillRect(0, 0, 128, 256)
        ctx.strokeStyle = '#cc2222'; ctx.lineWidth = 12; ctx.strokeRect(0, 0, 128, 256)
        ctx.beginPath()
        ctx.moveTo(64, 0); ctx.lineTo(64, 256)
        ctx.moveTo(0, 85);  ctx.lineTo(128, 85)
        ctx.moveTo(0, 170); ctx.lineTo(128, 170)
        ctx.stroke()
        return new THREE.CanvasTexture(c)
    })
}

// ============================================================
// BUILDINGS
// ============================================================
const homeBodyMat  = new THREE.MeshStandardMaterial({ color: 0xddccaa })
const homeRoofMat  = new THREE.MeshStandardMaterial({ map: createBrickTexture(), roughness: 0.8 })
const eduMat       = new THREE.MeshStandardMaterial({ map: createEduTexture(), roughness: 0.6 })
const workMat      = new THREE.MeshStandardMaterial({ map: createWorkTexture(), metalness: 0.6, roughness: 0.3 })
const phoneMatBase = new THREE.MeshStandardMaterial({ color: 0xcc2222, metalness: 0.3, roughness: 0.4 })
const phoneMatDark = new THREE.MeshStandardMaterial({ color: 0x111111 })

let closestBldg = null
let isPanelOpen  = false
const interactableBuildings = []

const buildingAngles = [
    { name: 'Home',                    actionStr: 'View Address',          angle: Math.PI / 4,     r: 31, type: 'home'  },
    { name: 'Educational Institution', actionStr: 'View Education',        angle: 3 * Math.PI / 4, r: 54, type: 'edu'   },
    { name: 'Work Place',              actionStr: 'View Skills and Works',  angle: 5 * Math.PI / 4, r: 31, type: 'work'  },
    { name: 'Phone Booth',             actionStr: 'View Contact',           angle: 7 * Math.PI / 4, r: 53, type: 'phone' }
]

function createBuildingLabel(text, yOffset) {
    const geo = new TextGeometry(text, { font, size: 1.2, height: 0.2 })
    geo.computeBoundingBox()
    geo.translate(-(geo.boundingBox.max.x - geo.boundingBox.min.x) / 2, 0, 0)
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xaaccff, emissiveIntensity: 0.0 })
    lampsDynamic.push({ light: { intensity: 0 }, material: mat })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.y = yOffset
    mesh.rotation.y = Math.PI
    return mesh
}

const bldgGroup = new THREE.Group()

buildingAngles.forEach(b => {
    const bGroup = new THREE.Group()
    let colRadius = 3, labelY = 0

    if (b.type === 'home') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(6, 4, 6), homeBodyMat)
        body.position.y = 2; body.castShadow = !isLowEnd; body.receiveShadow = !isLowEnd
        const roof = new THREE.Mesh(new THREE.ConeGeometry(4.5, 3, 4, 4), homeRoofMat)
        roof.position.y = 5.5; roof.castShadow = !isLowEnd
        const doorTex = new THREE.TextureLoader().load('./door.jpg')
        const door = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.6), new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.8 }))
        body.rotation.y = Math.PI; roof.rotation.y = Math.PI * 1.25
        door.rotation.y = Math.PI; door.position.set(0, 1.3, -3.01)
        bGroup.add(body, roof, door); colRadius = 4; labelY = 8

    } else if (b.type === 'edu') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 8), eduMat)
        body.position.y = 4; body.castShadow = !isLowEnd; body.receiveShadow = !isLowEnd
        bGroup.add(body); colRadius = 6; labelY = 10

    } else if (b.type === 'work') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(6, 12, 6), workMat)
        body.position.y = 6; body.castShadow = !isLowEnd; body.receiveShadow = !isLowEnd
        bGroup.add(body); colRadius = 4; labelY = 14

    } else if (b.type === 'phone') {
        const pMats = [phoneMatBase, phoneMatBase, phoneMatBase, phoneMatBase, phoneMatDark, phoneMatBase]
        const body  = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 2), pMats)
        body.position.y = 2; body.castShadow = !isLowEnd
        const glassMat = new THREE.MeshStandardMaterial({ map: createPhoneWindowTexture(), transparent: true, depthWrite: false, roughness: 0.1, metalness: 0.8 })
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(2, 4), glassMat)
        body.rotation.y = Math.PI; glass.rotation.y = Math.PI
        glass.position.set(0, 2, -1.01)
        bGroup.add(body, glass); colRadius = 2; labelY = 5
    }

    bGroup.add(createBuildingLabel(b.name, labelY))
    bGroup.position.set(Math.cos(b.angle) * b.r, 0, Math.sin(b.angle) * b.r)
    bGroup.rotation.y = -b.angle - Math.PI / 2
    if (b.r > 40) bGroup.rotation.y += Math.PI

    bldgGroup.add(bGroup)
    treeColliders.push({ x: bGroup.position.x, z: bGroup.position.z, radius: colRadius })
    interactableBuildings.push({ x: bGroup.position.x, z: bGroup.position.z, info: b })
})
scene.add(bldgGroup)

// ============================================================
// WELCOME SIGNBOARD
// ============================================================
;(function createSignboard() {
    const signGroup = new THREE.Group()
    const poleMat   = new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.7, roughness: 0.3 })
    const pole      = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7, 12), poleMat)
    pole.position.y = 3.8; pole.castShadow = !isLowEnd
    signGroup.add(pole)

    const boardW       = 3
    const boardH       = boardW * (1920 / 1600)
    const boardBackMat = new THREE.MeshStandardMaterial({ color: 0x0a0a1a, roughness: 0.5 })
    const boardBack    = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.1, boardH + 0.1, 0.08), boardBackMat)
    boardBack.position.y = 7 + boardH / 2 + 0.3
    boardBack.castShadow = !isLowEnd
    signGroup.add(boardBack)

    const boardFaceMat = new THREE.MeshStandardMaterial({ color: 0x0d0d22, emissive: 0x0d0d22, emissiveIntensity: 0.3, roughness: 0.6 })
    const boardFace    = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), boardFaceMat)
    boardFace.position.y = boardBack.position.y
    boardFace.position.z = 0.06
    signGroup.add(boardFace)

    const boardTop  = boardBack.position.y
    const borderMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.0, roughness: 0.2 })
    lampsDynamic.push({ light: { intensity: 0 }, material: borderMat })

    const bT = 0.08, fi = 0.10
    const fw = boardW - fi * 2
    const fh = boardH - fi * 2
    const fz = 0.09

    ;[
        { w: fw + bT * 2, h: bT, d: 0.04, x: 0,       y: boardTop + fh / 2, z: fz },
        { w: fw + bT * 2, h: bT, d: 0.04, x: 0,       y: boardTop - fh / 2, z: fz },
        { w: bT,          h: fh, d: 0.04, x: -fw / 2, y: boardTop,           z: fz },
        { w: bT,          h: fh, d: 0.04, x:  fw / 2, y: boardTop,           z: fz }
    ].forEach(f => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(f.w, f.h, f.d), borderMat)
        m.position.set(f.x, f.y, f.z); signGroup.add(m)
    })

    const boardLight = new THREE.PointLight(0xffffff, 1.0, 12)
    boardLight.position.set(0, boardTop, 2)
    if (!isLowEnd) signGroup.add(boardLight)
    lampsDynamic.push({ light: boardLight, material: boardFaceMat })

    const textMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.4, roughness: 0.3 })
    lampsDynamic.push({ light: { intensity: 0 }, material: textMat })

    const signLines = [
        { text: 'Explore',         size: 0.30 },
        { text: 'the park,',       size: 0.30 },
        { text: '',                size: 0.15 },
        { text: 'Visit all the',   size: 0.22 },
        { text: 'buildings and',   size: 0.22 },
        { text: 'objects to know', size: 0.22 },
        { text: 'more about me,',  size: 0.22 },
        { text: '',                size: 0.15 },
        { text: 'thank you :)',    size: 0.25 }
    ]

    let cursorY = boardTop + fh / 2 - 0.25
    signLines.forEach(line => {
        if (!line.text) { cursorY -= line.size; return }
        const geo = new TextGeometry(line.text, { font, size: line.size, height: 0.015 })
        geo.computeBoundingBox()
        geo.translate(-(geo.boundingBox.max.x - geo.boundingBox.min.x) / 2, 0, 0)
        const mesh = new THREE.Mesh(geo, textMat)
        mesh.position.set(0, cursorY - line.size, fz + 0.02)
        signGroup.add(mesh)
        cursorY -= line.size + 0.12
    })

    signGroup.position.set(canalRadius + 5, -2, 2)
    signGroup.rotation.y = Math.PI / 1.5
    scene.add(signGroup)
    treeColliders.push({ x: signGroup.position.x, z: signGroup.position.z, radius: 0.5 })
})()

// ============================================================
// TREES
// ============================================================
const treeTrunkGeo = new THREE.CylinderGeometry(0.3, 0.5, 2, 6)
const treeTopGeo   = new THREE.IcosahedronGeometry(2, isLowEnd ? 0 : 1)
const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033 })
const treeTopMat   = new THREE.MeshStandardMaterial({ color: 0x32CD32, flatShading: true })
const treesGroup   = new THREE.Group()

function createTree(x, z, scale = 1) {
    const tree  = new THREE.Group()
    const trunk = new THREE.Mesh(treeTrunkGeo, treeTrunkMat)
    trunk.position.y = 1; trunk.castShadow = !isLowEnd
    const top = new THREE.Mesh(treeTopGeo, treeTopMat)
    top.position.y = 3; top.castShadow = !isLowEnd
    tree.add(trunk, top)
    tree.position.set(x, 0, z)
    tree.scale.setScalar(scale)
    tree.rotation.y = Math.random() * Math.PI * 2
    treesGroup.add(tree)
    treeColliders.push({ x, z, radius: 0.5 * scale })
}

const maxTrees = isLowEnd ? 80 : (isMobile ? 130 : 200)
let treeCount  = 0

for (let i = 0; i < Math.PI * 2 && treeCount < maxTrees; i += Math.PI / 100) {
    const angle = Math.random() * Math.PI * 2
    const tooCloseToBuilding = buildingAngles.some(b => {
        let diff = Math.abs(angle - b.angle)
        if (diff > Math.PI) diff = Math.PI * 2 - diff
        return diff < 0.25
    })
    if (tooCloseToBuilding) continue

    let spawnDiff = Math.abs(angle)
    if (spawnDiff > Math.PI) spawnDiff = Math.PI * 2 - spawnDiff
    if (spawnDiff < 0.3) continue

    const isInnerBank = Math.random() < 0.3
    const tRadius = isInnerBank ? 31.5 + Math.random() * 2 : 52.5 + Math.random() * 28
    const tScale  = isInnerBank ? 0.6 + Math.random() * 0.5 : 0.8 + Math.random() * 0.7
    createTree(Math.cos(angle) * tRadius, Math.sin(angle) * tRadius, tScale)
    treeCount++
}
scene.add(treesGroup)

// ============================================================
// FENCE
// ============================================================
const fenceRadius  = 83
const fenceMat     = new THREE.MeshStandardMaterial({ color: 0x654321, roughness: 0.8 })
const fencePostGeo = new THREE.CylinderGeometry(0.2, 0.2, 1.8, 6)
const fenceSegs    = isLowEnd ? 64 : 128

const topRail = new THREE.Mesh(new THREE.TorusGeometry(fenceRadius, 0.15, 6, fenceSegs), fenceMat)
topRail.rotation.x = Math.PI / 2; topRail.position.y = 1.2; topRail.castShadow = !isLowEnd
scene.add(topRail)

const midRail = new THREE.Mesh(new THREE.TorusGeometry(fenceRadius, 0.15, 6, fenceSegs), fenceMat)
midRail.rotation.x = Math.PI / 2; midRail.position.y = 0.6; midRail.castShadow = !isLowEnd
scene.add(midRail)

const fenceGroup = new THREE.Group()
const fenceStep  = isLowEnd ? Math.PI / 48 : Math.PI / 64
for (let a = 0; a < Math.PI * 2; a += fenceStep) {
    const post = new THREE.Mesh(fencePostGeo, fenceMat)
    post.position.set(Math.cos(a) * fenceRadius, 0.9, Math.sin(a) * fenceRadius)
    post.castShadow = !isLowEnd
    fenceGroup.add(post)
}
scene.add(fenceGroup)

// ============================================================
// 3D WELCOME TEXT (physics letters)
// ============================================================
const letterMeshes = []
const welcomeLine  = 'WELCOME TO MY ECO FRIENDLY PORTFOLIO'
let totalWidth     = 0

for (const ch of welcomeLine) totalWidth += ch === ' ' ? 0.6 : 1.0
let currentX = -totalWidth / 2

for (const ch of welcomeLine) {
    if (ch === ' ') { currentX += 0.8; continue }
    const charGeo = new TextGeometry(ch, { font, size: 1.0, height: 0.4 })
    charGeo.computeBoundingBox()
    const cw = charGeo.boundingBox.max.x - charGeo.boundingBox.min.x
    charGeo.translate(-cw / 2, -0.5, -0.2)
    const charMat  = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xaaccff, emissiveIntensity: 0.0, metalness: 0.1, roughness: 0.5 })
    lampsDynamic.push({ light: { intensity: 0 }, material: charMat })
    const charMesh = new THREE.Mesh(charGeo, charMat)
    charMesh.position.set(currentX + cw / 2, 0.5, 0)
    charMesh.castShadow = !isLowEnd
    scene.add(charMesh)
    letterMeshes.push({ mesh: charMesh, velocity: new THREE.Vector3(), angularVelocity: new THREE.Vector3(), active: false, radius: 0.7 })
    currentX += cw + 0.2
}

// ============================================================
// WASD HINT SIGN
// ============================================================
let _wasdPoleGroup = null, _wasdSignMat = null, _wasdBorderMat = null

;(function createWasdSign() {
    const g       = new THREE.Group()
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.6, roughness: 0.4 })
    const pole    = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 4, 8), poleMat)
    pole.position.y = 2; pole.castShadow = !isLowEnd
    g.add(pole)

    const bw = 4.5, bh = 1.4
    const boardMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x111111, emissiveIntensity: 0.2, roughness: 0.6 })
    const board    = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.07), boardMat)
    board.position.y = 4 + bh / 2
    g.add(board)

    const bMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.8, roughness: 0.2 })
    lampsDynamic.push({ light: { intensity: 0 }, material: bMat })

    const by = board.position.y
    ;[
        { w: bw + 0.06, h: 0.06, d: 0.04, x: 0,       y: by + bh / 2, z: 0.06 },
        { w: bw + 0.06, h: 0.06, d: 0.04, x: 0,       y: by - bh / 2, z: 0.06 },
        { w: 0.06,      h: bh,   d: 0.04, x: -bw / 2, y: by,           z: 0.06 },
        { w: 0.06,      h: bh,   d: 0.04, x:  bw / 2, y: by,           z: 0.06 }
    ].forEach(p => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d), bMat)
        m.position.set(p.x, p.y, p.z); g.add(m)
    })

    const tMat  = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.3, roughness: 0.3 })
    lampsDynamic.push({ light: { intensity: 0 }, material: tMat })

    const label = isMobile ? 'Buttons / Arrows to Move' : 'W A S D  /  Arrow Keys to Move'
    const geo   = new TextGeometry(label, { font, size: isMobile ? 0.18 : 0.22, height: 0.01 })
    geo.computeBoundingBox()
    geo.translate(-(geo.boundingBox.max.x - geo.boundingBox.min.x) / 2, -0.11, 0)
    const textMesh = new THREE.Mesh(geo, tMat)
    textMesh.position.set(0, by, 0.07)
    g.add(textMesh)

    g.position.set(roadInner + 7.5, 0, -6)
    scene.add(g)
    _wasdPoleGroup = g; _wasdSignMat = tMat; _wasdBorderMat = bMat
})()

// ============================================================
// PLAYER GROUP
// ============================================================
const player = new THREE.Group()
player.position.set(roadInner + 7.5, 0, 0)
player.rotation.y = Math.PI / 2
scene.add(player)
const playerCollisionRadius = 1.0

// ============================================================
// CHARACTER ANIMATION STATE
// ============================================================
let mixer = null, currentAction = null
let boySkateAction = null, boyIdleAction = null
let girlIdleAction = null, girlCycleA = null, girlCycleB = null
let girlIsMoving   = false

function playBoyAction(newAction) {
    if (!newAction || currentAction === newAction) return
    if (currentAction) currentAction.fadeOut(0.20)
    newAction.reset().fadeIn(0.20).play()
    currentAction = newAction
}

function setGirlMoving(moving) {
    if (!mixer || moving === girlIsMoving) return
    girlIsMoving = moving
    if (moving) {
        if (girlIdleAction) girlIdleAction.fadeOut(0.20)
        if (girlCycleA) { girlCycleA.reset().fadeIn(0.20).play() }
        if (girlCycleB) { girlCycleB.reset().fadeIn(0.20).play() }
    } else {
        if (girlCycleA) girlCycleA.fadeOut(0.20)
        if (girlCycleB) girlCycleB.fadeOut(0.20)
        if (girlIdleAction) girlIdleAction.reset().fadeIn(0.20).play()
    }
}

// ============================================================
// GLB LOADER
// ============================================================
const dracoLoader = new DRACOLoader()
dracoLoader.setDecoderPath('./draco/')

const gltfLoader = new GLTFLoader()
gltfLoader.setDRACOLoader(dracoLoader)

const gltfCache = {}

const loadingOverlay = document.createElement('div')
loadingOverlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.85);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-family:monospace;font-size:18px;z-index:9999;gap:16px;'
loadingOverlay.innerHTML = '<div>Loading assets...</div><div style="width:260px;height:6px;background:#222;border-radius:3px;overflow:hidden;"><div id="glbLoadBar" style="height:100%;width:0%;background:#4CAF50;transition:width 0.3s;border-radius:3px;"></div></div><div id="glbLoadLabel" style="font-size:14px;color:#aaa;">Preparing...</div>'
document.body.appendChild(loadingOverlay)

let filesLoaded = 0
const totalFiles = 2

function preloadModel(file, key) {
    return new Promise((resolve, reject) => {
        gltfLoader.load(file, gltf => {
            gltfCache[key] = gltf
            filesLoaded++
            const bar = document.getElementById('glbLoadBar')
            const lbl = document.getElementById('glbLoadLabel')
            if (bar) bar.style.width = (filesLoaded / totalFiles * 100) + '%'
            if (lbl) lbl.innerText = file + ' loaded'
            resolve()
        }, undefined, reject)
    })
}

Promise.all([
    preloadModel('./boy.glb',  'boy'),
    preloadModel('./girl.glb', 'girl')
]).then(() => {
    const bar = document.getElementById('glbLoadBar')
    const lbl = document.getElementById('glbLoadLabel')
    if (bar) bar.style.width = '100%'
    if (lbl) lbl.innerText = 'Ready!'
    setTimeout(() => {
        loadingOverlay.style.cssText += 'opacity:0;transition:opacity 0.5s;'
        setTimeout(() => loadingOverlay.remove(), 500)
    }, 300)
}).catch(err => {
    console.error('Preload failed:', err)
    const lbl = document.getElementById('glbLoadLabel')
    if (lbl) lbl.innerText = 'Load failed. Check console.'
})

// ============================================================
// LOAD CHARACTER
// ============================================================
function loadCharacter(charName) {
    player.children
        .filter(c => c !== torchGroup && c !== nameSprite)
        .forEach(c => player.remove(c))

    mixer = null; currentAction = null
    boySkateAction = null; boyIdleAction = null
    girlIdleAction = null; girlCycleA = null; girlCycleB = null
    girlIsMoving   = false

    const gltf = gltfCache[charName]
    if (!gltf) { console.warn('Model not cached:', charName); return }

    const model = gltf.scene

    if (charName === 'girl') {
        model.scale.set(2, 2, 2); model.position.set(0, 0.8, 0); model.rotation.y = -Math.PI / 2
    } else {
        model.scale.set(7, 7, 7); model.position.set(0, 0.5, 0); model.rotation.y = Math.PI
    }

    model.traverse(child => {
        if (child.isMesh) { child.castShadow = !isLowEnd; child.receiveShadow = !isLowEnd }
    })
    player.add(model)
    mixer = new THREE.AnimationMixer(model)

    if (charName === 'boy') {
        const skateClip = THREE.AnimationClip.findByName(gltf.animations, 'Action')
        const idleClip  = THREE.AnimationClip.findByName(gltf.animations, 'idle')
        if (skateClip) { boySkateAction = mixer.clipAction(skateClip); boySkateAction.setLoop(THREE.LoopRepeat); boySkateAction.timeScale = (skateClip.duration * 5) / 15 }
        if (idleClip)  { boyIdleAction  = mixer.clipAction(idleClip);  boyIdleAction.setLoop(THREE.LoopRepeat);  boyIdleAction.timeScale  = (idleClip.duration  * 5) / 15 }
        if (boyIdleAction) { boyIdleAction.play(); currentAction = boyIdleAction }
    } else {
        const idleClip2 = THREE.AnimationClip.findByName(gltf.animations, 'ArmatureAction')
        const cycleAClip = THREE.AnimationClip.findByName(gltf.animations, 'Action')
        const cycleBClip = THREE.AnimationClip.findByName(gltf.animations, '3.')
            ?? gltf.animations.find(a => a.name.startsWith(' '))
            ?? gltf.animations[2]

        if (idleClip2)   { girlIdleAction = mixer.clipAction(idleClip2);   girlIdleAction.setLoop(THREE.LoopRepeat) }
        if (cycleAClip)  { girlCycleA     = mixer.clipAction(cycleAClip);  girlCycleA.setLoop(THREE.LoopRepeat) }
        if (cycleBClip)  { girlCycleB     = mixer.clipAction(cycleBClip);  girlCycleB.setLoop(THREE.LoopRepeat) }
        if (girlIdleAction) girlIdleAction.play()
    }
}

// ============================================================
// TORCH
// ============================================================
const torchGroup   = new THREE.Group()
const torchBodyMat = new THREE.MeshStandardMaterial({ color: 0x5c3a1e, roughness: 0.9 })
const torchBody    = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.6, 8), torchBodyMat)
torchBody.castShadow = !isLowEnd

const torchHead  = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.18, 8), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.6 }))
torchHead.position.y = 0.38

const torchGlowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.0 })
const torchGlow    = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), torchGlowMat)
torchGlow.position.y = 0.5

const torchLight  = new THREE.SpotLight(0xffffff, 0.0)
torchLight.angle = Math.PI / 5; torchLight.penumbra = 0.3; torchLight.decay = 1.5; torchLight.distance = 30

const torchTarget = new THREE.Object3D()
torchTarget.position.set(0, 0, -8)
torchGroup.add(torchTarget)
torchLight.target   = torchTarget
torchLight.position.y = 0.55
torchGroup.add(torchBody, torchHead, torchGlow, torchLight)

let torchAngleDeg = 0
torchGroup.position.set(0, 1.4, -0.6)
torchGroup.rotation.x = Math.PI / 2
torchGroup.rotation.y = Math.PI
player.add(torchGroup)
let isTorchOn = false

// ============================================================
// FLOATING NAMETAG
// ============================================================
const nsCanvas  = document.createElement('canvas')
nsCanvas.width  = 512; nsCanvas.height = 128
const nsCtx     = nsCanvas.getContext('2d')
const nameTex   = new THREE.CanvasTexture(nsCanvas)
const nameMat   = new THREE.SpriteMaterial({ map: nameTex, transparent: true })
const nameSprite = new THREE.Sprite(nameMat)
nameSprite.scale.set(3.2, 0.8, 1)
nameSprite.position.set(0, 4.8, 0)
player.add(nameSprite)

;(function drawPlaceholder() {
    nsCtx.clearRect(0, 0, 512, 128)
    nsCtx.fillStyle = 'rgba(20,20,30,0.65)'
    nsCtx.beginPath()
    if (nsCtx.roundRect) nsCtx.roundRect(6, 6, 500, 116, 40); else nsCtx.fillRect(6, 6, 500, 116)
    nsCtx.fill()
    nsCtx.fillStyle = 'rgba(255,255,255,0.3)'; nsCtx.font = 'italic 26px Arial'
    nsCtx.textAlign = 'center'; nsCtx.textBaseline = 'middle'
    nsCtx.fillText('Enter your name to begin...', 256, 64)
    nameTex.needsUpdate = true
})()

function redrawPlayerNametag(visitorName, emoji) {
    const W = 512, H = 128
    nsCtx.clearRect(0, 0, W, H)
    nsCtx.fillStyle = 'rgba(20,20,30,0.72)'
    nsCtx.beginPath()
    if (nsCtx.roundRect) nsCtx.roundRect(6, 6, W - 12, H - 12, 40); else nsCtx.fillRect(6, 6, W - 12, H - 12)
    nsCtx.fill()
    nsCtx.strokeStyle = 'rgba(255,255,255,0.18)'; nsCtx.lineWidth = 1.5
    nsCtx.beginPath()
    if (nsCtx.roundRect) nsCtx.roundRect(6, 6, W - 12, H - 12, 40); else nsCtx.strokeRect(6, 6, W - 12, H - 12)
    nsCtx.stroke()
    nsCtx.font = '52px serif'; nsCtx.textAlign = 'left'; nsCtx.textBaseline = 'middle'
    nsCtx.fillText(emoji, 28, H / 2)
    let fontSize = 38
    nsCtx.font = `bold ${fontSize}px Arial`
    while (nsCtx.measureText(visitorName).width > W - 110 && fontSize > 18) {
        fontSize -= 2; nsCtx.font = `bold ${fontSize}px Arial`
    }
    nsCtx.fillStyle = '#ffffff'; nsCtx.textAlign = 'left'
    nsCtx.fillText(visitorName, 96, H / 2 + 2)
    nameTex.needsUpdate = true
}

// ============================================================
// SPEED CONSTANTS
// ============================================================
let currentSpeed = 0
const maxSpeed   = 25
const acceleration = 6
const deceleration = 8
const brakeForce   = 15
const maxKmph      = 60

// ============================================================
// WIND STREAKS
// ============================================================
const windMat   = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0 })
const windGroup = new THREE.Group()
const streakGeo = new THREE.BoxGeometry(0.04, 0.04, 5)
const streaks   = []
const streakCount = isLowEnd ? 1 : (isMobile ? 2 : 3)

function createStreak(xOffset) {
    const streak = new THREE.Mesh(streakGeo, windMat)
    streak.position.set(xOffset, 3 + Math.random() * 0.8, (Math.random() - 0.5) * 6)
    windGroup.add(streak); streaks.push(streak)
}
for (let i = 0; i < streakCount; i++) createStreak(-1.2 - Math.random() * 0.4)
for (let i = 0; i < streakCount; i++) createStreak(1.2 + Math.random() * 0.4)
scene.add(windGroup)

// ============================================================
// KEYBOARD INPUT
// ============================================================
const keys = { w: false, a: false, s: false, d: false, ' ': false, e: false }

window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase()
    if (k in keys) keys[k] = true
    if ((k === 'e' || k === ' ') && closestBldg && !isPanelOpen && !isWelcomeOpen) openPanel(closestBldg)
    if (e.key === 'ArrowUp')    { keys.w = true; e.preventDefault() }
    if (e.key === 'ArrowDown')  { keys.s = true; e.preventDefault() }
    if (e.key === 'ArrowLeft')  { keys.a = true; e.preventDefault() }
    if (e.key === 'ArrowRight') { keys.d = true; e.preventDefault() }
})
window.addEventListener('keyup', e => {
    const k = e.key.toLowerCase()
    if (k in keys) keys[k] = false
    if (e.key === 'ArrowUp')    keys.w = false
    if (e.key === 'ArrowDown')  keys.s = false
    if (e.key === 'ArrowLeft')  keys.a = false
    if (e.key === 'ArrowRight') keys.d = false
})

// ============================================================
// MOVEMENT BUTTON HANDLERS
// ============================================================
const touchTracker = {}

function addButtonListener(id, key) {
    const btn = document.getElementById(id)
    if (!btn) return

    const onPress = e => {
        e.preventDefault()
        keys[key] = true
        if ((key === ' ' || key === 'e') && closestBldg && !isPanelOpen && !isWelcomeOpen) openPanel(closestBldg)
    }
    const onRelease = e => { e.preventDefault(); keys[key] = false }

    const onTouchStart = e => {
        e.preventDefault()
        if (!touchTracker[key]) touchTracker[key] = {}
        for (const t of e.changedTouches) touchTracker[key][t.identifier] = true
        keys[key] = true
        if ((key === ' ' || key === 'e') && closestBldg && !isPanelOpen && !isWelcomeOpen) openPanel(closestBldg)
    }
    const onTouchEnd = e => {
        e.preventDefault()
        if (!touchTracker[key]) return
        for (const t of e.changedTouches) delete touchTracker[key][t.identifier]
        if (Object.keys(touchTracker[key]).length === 0) keys[key] = false
    }

    btn.addEventListener('touchstart',  onTouchStart, { passive: false })
    btn.addEventListener('touchend',    onTouchEnd,   { passive: false })
    btn.addEventListener('touchcancel', onTouchEnd,   { passive: false })
    btn.addEventListener('mousedown',   onPress)
    btn.addEventListener('mouseup',     onRelease)
    btn.addEventListener('mouseleave',  onRelease)
}

addButtonListener('btnLeft',     'a')
addButtonListener('btnRight',    'd')
addButtonListener('btnForward',  'w')
addButtonListener('btnBackward', 's')
addButtonListener('brakeBtn',    ' ')

// ============================================================
// INFO PANEL
// ============================================================
const panelContent = {
    home: {
        title: 'Address (A Little About Me)',
        body: `<p style="margin-bottom:8px;">Hello stranger,</p>
               <p style="margin-bottom:8px;">Welcome to my little corner of the internet.</p>
               <p style="margin-bottom:25px;">I was born and brought up in Dhaka. Later, to explore new opportunities and gain valuable experience while pursuing my undergraduate studies, I chose to move to Chittagong.</p>
               <ul style="list-style-type:disc;margin-left:20px;color:#eee;line-height:1.6;">
                 <li style="margin-bottom:10px;">Permanent Address: 27 New Paltan Line, Dhaka-1205</li>
                 <li>Present Address: CUET Campus, Chittagong</li>
               </ul>`
    },
    edu: {
        title: 'Education',
        body: `<div style="margin-bottom:25px;"><p style="margin-bottom:4px;font-weight:bold;">Secondary School Certificate (SSC)</p><p style="color:#bbb;">Rayhan School and College / BMARPC</p></div>
               <div style="margin-bottom:25px;"><p style="margin-bottom:4px;font-weight:bold;">Higher Secondary School Certificate (HSC)</p><p style="color:#bbb;">Dhaka City College</p></div>
               <div><p style="margin-bottom:4px;font-weight:bold;">Bachelor of Science in Computer Science and Engineering (Ongoing)</p><p style="color:#bbb;">Chittagong University of Engineering and Technology (CUET)</p></div>`
    },
    work: {
        title: 'What I Do',
        body: `<p style="margin-bottom:8px;">Hello, I am Arnob, a passionate and curious explorer with a strong interest in both creative and technical fields. I have gained experience working on a variety of projects, including 3D modeling, 2D and 3D animation, web development, and game development.</p>
               <p style="margin-bottom:20px;">I enjoy exploring new ideas.</p>
               <p style="margin-bottom:4px;">You can also view my portfolio and services on Fiverr:</p>
               <p style="margin-bottom:25px;"><a href="https://www.fiverr.com/users/arnob_mozumder" target="_blank" style="color:#4CAF50;font-weight:bold;">fiverr.com/users/arnob_mozumder</a></p>
               <p style="margin-bottom:10px;font-weight:bold;">Technical Skills</p>
               <ul style="list-style-type:disc;margin-left:20px;color:#eee;line-height:1.6;">
                 <li style="margin-bottom:6px;">3D Design and Animation: Blender</li>
                 <li style="margin-bottom:6px;">Web Development: HTML, CSS, JavaScript, Three.js</li>
                 <li style="margin-bottom:6px;">Game Development: Unity (2D and 3D)</li>
                 <li>Programming Languages: C++, C#</li>
               </ul>`
    },
    phone: {
        title: 'Contact',
        body: `<p style="margin-bottom:25px;">Say hello</p>
               <p style="margin-bottom:15px;">WhatsApp: 01621550311</p>
               <p style="margin-bottom:15px;">Facebook: <a href="https://www.facebook.com/amozumder8" target="_blank" style="color:#4CAF50;font-weight:bold;">facebook.com/amozumder8</a></p>
               <p>Instagram: <a href="https://www.instagram.com/arnobb.m/" target="_blank" style="color:#4CAF50;font-weight:bold;">instagram.com/arnobb.m</a></p>`
    }
}

function openPanel(bldg) {
    const content = panelContent[bldg.info.type]
    if (!content) return
    document.getElementById('panelTitle').innerText = content.title
    document.getElementById('panelBody').innerHTML  = content.body
    document.getElementById('infoPanel').classList.remove('hidden')
    isPanelOpen = true; currentSpeed = 0
}

function closePanel() {
    document.getElementById('infoPanel').classList.add('hidden')
    isPanelOpen = false; keys[' '] = false; keys['e'] = false
}

const closePanelBtn = document.getElementById('closePanel')
if (closePanelBtn) {
    closePanelBtn.addEventListener('click',    closePanel)
    closePanelBtn.addEventListener('touchend', e => { e.preventDefault(); closePanel() })
}

// ============================================================
// NIGHT MODE & TORCH CONTROLS
// ============================================================
const modeToggleBtn = document.getElementById('modeToggle')
if (modeToggleBtn) {
    modeToggleBtn.addEventListener('click', () => {
        isNightMode = !isNightMode
        modeToggleBtn.innerText = isNightMode ? 'Day Mode' : 'Night Mode'
        const subtitle = document.querySelector('#authorProfile small')
        if (subtitle) {
            subtitle.style.color      = isNightMode ? 'rgba(150,220,255,0.9)' : 'rgba(255,255,255,0.5)'
            subtitle.style.textShadow = isNightMode ? '0 0 8px rgba(100,180,255,0.9)' : 'none'
        }
    })
}

const torchToggleBtn = document.getElementById('torchToggle')
if (torchToggleBtn) {
    torchToggleBtn.addEventListener('click', () => {
        isTorchOn = !isTorchOn
        torchToggleBtn.classList.toggle('active', isTorchOn)
        torchLight.intensity           = isTorchOn ? 3.5 : 0.0
        torchGlowMat.emissiveIntensity = isTorchOn ? 1.5 : 0.0
    })
}

const torchSlider      = document.getElementById('torchAngleSlider')
const torchSliderLabel = document.getElementById('torchAngleLabel')
if (torchSlider) {
    torchSlider.addEventListener('input', () => {
        torchAngleDeg = parseInt(torchSlider.value)
        if (torchSliderLabel) torchSliderLabel.innerText = torchAngleDeg + '°'
        torchGroup.rotation.x = Math.PI / 2 + (torchAngleDeg * Math.PI / 180)
        torchGroup.rotation.y = Math.PI
    })
}

// ============================================================
// CAMERA & RENDERER
// ============================================================
const sizes  = { width: window.innerWidth, height: window.innerHeight }
const camera = new THREE.PerspectiveCamera(75, sizes.width / sizes.height, 0.1, 1000)
scene.add(camera)

window.addEventListener('resize', () => {
    sizes.width  = window.innerWidth
    sizes.height = window.innerHeight
    camera.aspect = sizes.width / sizes.height
    camera.updateProjectionMatrix()
    renderer.setSize(sizes.width, sizes.height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.0 : 1.5))
})

const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: 'low-power' })
renderer.setSize(sizes.width, sizes.height)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.0 : 1.5))
renderer.shadowMap.enabled = !isLowEnd
renderer.shadowMap.type    = THREE.BasicShadowMap

const currentCameraPos = new THREE.Vector3()
const currentLookAt    = new THREE.Vector3()
const initialOffset    = new THREE.Vector3(0, 7, 14)
initialOffset.applyMatrix4(new THREE.Matrix4().makeRotationY(player.rotation.y))
currentCameraPos.copy(player.position.clone().add(initialOffset))
currentLookAt.copy(player.position)

// ============================================================
// AUDIO SETUP
// ============================================================
let sound = null
let audioListener = null
let musicStarted = false
let isMuted = false

// Sound effects
let bicycleSound = null
let cycleWaterSound = null
let hitSound = null
let cycleWaterPlaying = false
let bicyclePlaying = false
let lastHitTime = 0

function initializeAudio() {
    audioListener = new THREE.AudioListener()
    camera.add(audioListener)

    sound = new THREE.Audio(audioListener)
    bicycleSound = new THREE.Audio(audioListener)
    cycleWaterSound = new THREE.Audio(audioListener)
    hitSound = new THREE.Audio(audioListener)
    
    const audioLoader = new THREE.AudioLoader()
    
    audioLoader.load('./background.mp3', function(buffer) {
        sound.setBuffer(buffer)
        sound.setLoop(true)
        sound.setVolume(0.5)
    }, undefined, function(error) {
        console.warn('Background audio loading failed:', error)
    })
    
    audioLoader.load('./bicycle.mp3', function(buffer) {
        bicycleSound.setBuffer(buffer)
        bicycleSound.setLoop(true)
        bicycleSound.setVolume(0.3)
    }, undefined, function(error) {
        console.warn('Bicycle audio loading failed:', error)
    })
    
    audioLoader.load('./cyclewater.mp3', function(buffer) {
        cycleWaterSound.setBuffer(buffer)
        cycleWaterSound.setLoop(true)
        cycleWaterSound.setVolume(0.4)
    }, undefined, function(error) {
        console.warn('Water audio loading failed:', error)
    })
    
    audioLoader.load('./hit.mp3', function(buffer) {
        hitSound.setBuffer(buffer)
        hitSound.setLoop(false)
        hitSound.setVolume(0.6)
    }, undefined, function(error) {
        console.warn('Hit audio loading failed:', error)
    })
}

function startMusic() {
    if (musicStarted || !sound) return
    musicStarted = true
    sound.play().catch(function(err) {
        console.warn('Autoplay blocked:', err)
        document.addEventListener('click', function() {
            if (sound && !sound.isPlaying) sound.play()
        }, { once: true })
        document.addEventListener('touchstart', function() {
            if (sound && !sound.isPlaying) sound.play()
        }, { once: true })
    })
}

function playHitSound(currentTime) {
    if (!hitSound || !hitSound.buffer || isMuted) return
    
    // Debounce: only play hit sound once per 0.3 seconds max
    if (currentTime - lastHitTime < 0.3) return
    lastHitTime = currentTime
    
    // Only play if not already playing to avoid overlap
    if (hitSound.isPlaying) {
        return
    }
    
    try {
        hitSound.play().catch(function(err) {
            console.warn('Hit sound play failed:', err)
        })
    } catch (error) {
        console.warn('Error playing hit sound:', error)
    }
}

initializeAudio()

// Mute toggle button
const muteToggleBtn = document.getElementById('muteToggle')
if (muteToggleBtn) {
    muteToggleBtn.addEventListener('click', function() {
        if (!sound) return
        isMuted = !isMuted
        
        if (isMuted) {
            sound.setVolume(0)
            bicycleSound.setVolume(0)
            cycleWaterSound.setVolume(0)
            hitSound.setVolume(0)
            // Stop any playing sound effects
            if (bicyclePlaying && bicycleSound) bicycleSound.stop()
            if (cycleWaterPlaying && cycleWaterSound) cycleWaterSound.stop()
            if (hitSound.isPlaying) hitSound.stop()
            bicyclePlaying = false
            cycleWaterPlaying = false
        } else {
            sound.setVolume(0.5)
            bicycleSound.setVolume(0.3)
            cycleWaterSound.setVolume(0.4)
            hitSound.setVolume(0.6)
        }
        
        muteToggleBtn.textContent = isMuted ? '🔇 Music' : '🔊 Music'
        muteToggleBtn.classList.toggle('muted', isMuted)
    })
}

// ============================================================
// COLLISION
// ============================================================
function checkCollision(newX, newZ) {
    if (Math.hypot(newX, newZ) > fenceRadius - playerCollisionRadius) return true
    return treeColliders.some(col => Math.hypot(col.x - newX, col.z - newZ) < col.radius + playerCollisionRadius)
}

// ============================================================
// ANIMATION LOOP
// ============================================================
const clock        = new THREE.Clock()
let previousTime   = 0
let ripples        = []
let lastRippleTime = 0
let frameSkip      = 0

const speedUI   = document.getElementById('speedValue')
const promptEl  = document.getElementById('interactionPrompt')

// Reusable vectors to avoid per-frame allocation
const _step       = new THREE.Vector3()
const _nextPos    = new THREE.Vector3()
const _rotMat     = new THREE.Matrix4()
const _camOffset  = new THREE.Vector3()
const _lookTarget = new THREE.Vector3()

function tick() {
    const elapsedTime = clock.getElapsedTime()
    const deltaTime   = Math.min(elapsedTime - previousTime, 0.05)
    previousTime      = elapsedTime
    frameSkip         = (frameSkip + 1) % 2

    // --- Day / Night transition ---
    const targetSet = isNightMode ? nightColors : dayColors
    const ts        = 1.5 * deltaTime
    scene.background.lerp(targetSet.bg, ts)
    scene.fog.color.lerp(targetSet.bg, ts)
    ambientLight.color.lerp(targetSet.ambient, ts)
    ambientLight.intensity     = THREE.MathUtils.lerp(ambientLight.intensity,     targetSet.ambientInt, ts)
    directionalLight.color.lerp(targetSet.dir, ts)
    directionalLight.intensity = THREE.MathUtils.lerp(directionalLight.intensity, targetSet.dirInt,     ts)

    for (const item of lampsDynamic) {
        item.light.intensity            = THREE.MathUtils.lerp(item.light.intensity,            targetSet.lampInt,       ts)
        item.material.emissiveIntensity = THREE.MathUtils.lerp(item.material.emissiveIntensity, targetSet.lampInt / 1.5, ts)
    }

    if (isTorchOn) {
        const flicker = isNightMode ? (1.0 + Math.sin(elapsedTime * 18) * 0.08 + Math.random() * 0.06) : 1.0
        torchLight.intensity           = 3.5 * flicker
        torchGlowMat.emissiveIntensity = 1.5 * flicker
    }

    // --- Interaction proximity ---
    let localClosest = null, minDist = 14
    for (const bldg of interactableBuildings) {
        const dist = Math.hypot(player.position.x - bldg.x, player.position.z - bldg.z)
        if (dist < minDist) { minDist = dist; localClosest = bldg }
    }
    closestBldg = localClosest

    if (promptEl) {
        if (closestBldg && !isPanelOpen && !isWelcomeOpen) {
            promptEl.style.opacity = 1
            promptEl.innerText = isMobile
                ? `O = ${closestBldg.info.actionStr}`
                : `Press E / O to ${closestBldg.info.actionStr}`
        } else {
            promptEl.style.opacity = 0
        }
    }

    // --- Speed ---
    if (isPanelOpen || isWelcomeOpen) {
        currentSpeed = 0
        // Stop sound effects when panel or welcome is open
        if (bicyclePlaying && bicycleSound) {
            bicycleSound.stop()
            bicyclePlaying = false
        }
        if (cycleWaterPlaying && cycleWaterSound) {
            cycleWaterSound.stop()
            cycleWaterPlaying = false
        }
    } else if (keys.w) {
        currentSpeed = Math.min(currentSpeed + acceleration * deltaTime, maxSpeed)
    } else if (keys.s) {
        currentSpeed = Math.max(currentSpeed - acceleration * deltaTime, -15)
    } else {
        if (currentSpeed > 0) { currentSpeed = Math.max(0, currentSpeed - deceleration * deltaTime) }
        else if (currentSpeed < 0) { currentSpeed = Math.min(0, currentSpeed + deceleration * deltaTime) }
    }

    if (!isWelcomeOpen && keys[' ']) {
        if (currentSpeed > 0) currentSpeed = Math.max(0, currentSpeed - brakeForce * deltaTime)
        else if (currentSpeed < 0) currentSpeed = Math.min(0, currentSpeed + brakeForce * deltaTime)
    }

    const currentKmph = Math.abs(currentSpeed) / maxSpeed * maxKmph
    if (!keys.w && !keys.s && currentKmph <= 1) currentSpeed = 0

    if (speedUI) {
        speedUI.innerText = Math.round(currentKmph)
        if (currentKmph > 60)      { speedUI.style.color = '#ff4500'; speedUI.style.textShadow = '0 0 8px rgba(255,69,0,0.8)' }
        else if (currentKmph > 30) { speedUI.style.color = '#FFA500'; speedUI.style.textShadow = '0 0 8px rgba(255,165,0,0.8)' }
        else                       { speedUI.style.color = '#4CAF50'; speedUI.style.textShadow = '0 0 8px rgba(76,175,80,0.8)' }
    }

    // --- Animation ---
    const isMoving = currentSpeed !== 0
    if (mixer) {
        if (selectedChar === 'boy') {
            if (isMoving  && boySkateAction) playBoyAction(boySkateAction)
            if (!isMoving && boyIdleAction)  playBoyAction(boyIdleAction)
        } else {
            setGirlMoving(isMoving)
        }
        mixer.update(deltaTime)
    }

    // --- Wind streaks ---
    if (currentKmph > 15 && currentSpeed > 0) {
        windMat.opacity = Math.min(windMat.opacity + deltaTime * 2, 0.2 + (currentKmph / 80) * 0.6)
        for (const streak of streaks) {
            streak.position.z += currentSpeed * 1.5 * deltaTime
            if (streak.position.z > 4) {
                streak.position.z -= 8
                streak.position.y  = 3 + Math.random() * 0.8
                streak.scale.z     = 0.5 + Math.random()
            }
        }
    } else {
        windMat.opacity = Math.max(windMat.opacity - deltaTime * 4, 0)
    }
    windGroup.position.copy(player.position)
    windGroup.rotation.y = player.rotation.y

    // --- Fade WASD hint ---
    if (isMoving && _wasdPoleGroup?.visible) {
        if (_wasdSignMat)   _wasdSignMat.emissiveIntensity   = Math.max(0, _wasdSignMat.emissiveIntensity   - deltaTime * 1.2)
        if (_wasdBorderMat) _wasdBorderMat.emissiveIntensity = Math.max(0, _wasdBorderMat.emissiveIntensity - deltaTime * 1.2)
        if (_wasdSignMat?.emissiveIntensity <= 0) _wasdPoleGroup.visible = false
    }

    // --- Turning & movement ---
    if (!isWelcomeOpen) {
        const turnSpeed = 2.5 * deltaTime
        if (keys.a) player.rotation.y += turnSpeed
        if (keys.d) player.rotation.y -= turnSpeed
    }

    if (isMoving) {
        _step.set(0, 0, -currentSpeed * deltaTime)
        _rotMat.makeRotationY(player.rotation.y)
        _step.applyMatrix4(_rotMat)
        _nextPos.copy(player.position).add(_step)
        if (!checkCollision(_nextPos.x, _nextPos.z)) player.position.copy(_nextPos)
        else {
            currentSpeed = 0
            playHitSound(elapsedTime)
        }
    }

    // --- Letter physics ---
    for (const l of letterMeshes) {
        const ldist = player.position.distanceTo(l.mesh.position)
        if (ldist < playerCollisionRadius + l.radius && !l.active) {
            l.active = true
            playHitSound(elapsedTime)
            const hitNormal   = l.mesh.position.clone().sub(player.position).normalize()
            const impactSpeed = Math.max(10, Math.abs(currentSpeed) * 1.5)
            l.velocity.copy(hitNormal.multiplyScalar(impactSpeed))
            l.velocity.y += impactSpeed * 0.6
            l.angularVelocity.set((Math.random() - 0.5) * 15, (Math.random() - 0.5) * 15, (Math.random() - 0.5) * 15)
        }
        if (l.active) {
            l.mesh.position.addScaledVector(l.velocity, deltaTime)
            l.mesh.rotation.x += l.angularVelocity.x * deltaTime
            l.mesh.rotation.y += l.angularVelocity.y * deltaTime
            l.mesh.rotation.z += l.angularVelocity.z * deltaTime
            l.velocity.y -= 40 * deltaTime
            if (l.mesh.position.y < 0.5) {
                l.mesh.position.y = 0.5
                l.velocity.y *= -0.5; l.velocity.x *= 0.5; l.velocity.z *= 0.5
                l.angularVelocity.multiplyScalar(0.7)
                if (l.velocity.length() < 0.5) l.active = false
            }
        }
    }

    // --- Water & ripples ---
    const distToCenter = Math.hypot(player.position.x, player.position.z)
    const inCanal      = distToCenter < canalRadius

    if (inCanal) {
        player.position.y = THREE.MathUtils.lerp(player.position.y, -0.1, 5 * deltaTime)
        const rippleThreshold = Math.max(0.05, 0.3 - (currentKmph / 80) * 0.25)
        if (isMoving && elapsedTime - lastRippleTime > rippleThreshold) {
            ripples.push({ x: player.position.x, z: player.position.z, time: elapsedTime, intensity: 1.0 + (currentKmph / 80) * 1.5 })
            lastRippleTime = elapsedTime
        }
    } else {
        player.position.y = THREE.MathUtils.lerp(player.position.y, 0, 5 * deltaTime)
    }

    // --- Sound effects ---
    const isMovingForward = keys.w && currentSpeed > 0
    
    // Water sound takes priority
    if (inCanal && isMoving && currentSpeed > 0) {
        if (!cycleWaterPlaying && cycleWaterSound && !isMuted) {
            cycleWaterSound.play()
            cycleWaterPlaying = true
        }
        if (bicyclePlaying && bicycleSound) {
            bicycleSound.stop()
            bicyclePlaying = false
        }
    } 
    // Bicycle sound when moving forward on land
    else if (isMovingForward && !inCanal && bicycleSound && !isMuted) {
        if (!bicyclePlaying) {
            bicycleSound.play()
            bicyclePlaying = true
        }
        if (cycleWaterPlaying && cycleWaterSound) {
            cycleWaterSound.stop()
            cycleWaterPlaying = false
        }
    }
    // Stop sounds when not moving
    else {
        if (bicyclePlaying && bicycleSound) {
            bicycleSound.stop()
            bicyclePlaying = false
        }
        if (cycleWaterPlaying && cycleWaterSound) {
            cycleWaterSound.stop()
            cycleWaterPlaying = false
        }
    }

    if (!isMobile || frameSkip === 0) {
        ripples = ripples.filter(r => elapsedTime - r.time < 3.0)

        const positions = canalGeometry.attributes.position.array
        for (let pi = 0; pi < positions.length; pi += 3) {
            const vx = positions[pi], vz = -positions[pi + 1]
            let height = Math.sin(vx * 0.5 + elapsedTime) * 0.1 + Math.sin(vz * 0.5 + elapsedTime * 1.5) * 0.1
            for (const rip of ripples) {
                const age  = elapsedTime - rip.time
                const rdist = Math.hypot(vx - rip.x, vz - rip.z)
                const distFromRipple = Math.abs(rdist - age * 6.0)
                if (distFromRipple < 2.0)
                    height += Math.cos(distFromRipple * Math.PI) * Math.max(0, 1 - age / 3) * rip.intensity * 0.5
            }
            positions[pi + 2] = height
        }
        canalGeometry.attributes.position.needsUpdate = true
    }

    // --- Camera follow ---
    _camOffset.set(0, 5, 10)
    _rotMat.makeRotationY(player.rotation.y)
    _camOffset.applyMatrix4(_rotMat)
    currentCameraPos.lerp(player.position.clone().add(_camOffset), 5 * deltaTime)
    camera.position.copy(currentCameraPos)
    _lookTarget.copy(player.position).add(new THREE.Vector3(0, 1.5, 0))
    currentLookAt.lerp(_lookTarget, 10 * deltaTime)
    camera.lookAt(currentLookAt)

    renderer.render(scene, camera)
    window.requestAnimationFrame(tick)
}

tick()