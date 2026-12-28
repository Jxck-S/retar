// -*- mode: javascript; indent-tabs-mode: nil; c-basic-offset: 8 -*-
"use strict";

// Soft white glow that pulses behind aircraft squawking IDENT (setting: identGlow).
// The glow is its own layer below the aircraft, so it works with and without webGL. Only the
// layer's opacity is animated, and only while at least one aircraft on the map is squawking IDENT.

const identGlowPeriod = 3200; // milliseconds per pulse
const identGlowSize = 64; // pixels, resolution of the glow image
const identGlowFeatures = new ol.source.Vector();
let identGlowImage = null;
let identGlowLayer = null;
let identGlowRunning = false;

function identGlowStrength(now) {
    const phase = (now % identGlowPeriod) / identGlowPeriod * Math.PI * 2;
    return (0.2 + (Math.sin(phase - Math.PI / 2) + 1) * 0.225) * 0.65;
}

function createIdentGlowImage() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = identGlowSize;
    const ctx = canvas.getContext('2d');
    const center = identGlowSize / 2;
    const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);
    // solid in the middle, then a smooth falloff to the edge
    for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        gradient.addColorStop(0.25 + 0.75 * t, 'rgba(255,255,255,' + (1 - t * t * (3 - 2 * t)) + ')');
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, identGlowSize, identGlowSize);
    return canvas;
}

function createIdentGlowLayer() {
    identGlowLayer = new ol.layer.Vector({
        name: 'identGlow',
        source: identGlowFeatures,
        zIndex: 199, // just below the aircraft
        opacity: 0,
        updateWhileAnimating: true,
        updateWhileInteracting: true,
        displayInLayerSwitcher: false,
    });
    return identGlowLayer;
}

function animateIdentGlow() {
    if (identGlowFeatures.isEmpty()) {
        identGlowRunning = false;
        identGlowLayer.setOpacity(0);
        return;
    }
    if (aircraftPositionsSubGroup)
        identGlowLayer.setVisible(aircraftPositionsSubGroup.getVisible());
    identGlowLayer.setOpacity(identGlowStrength(performance.now()));
    // 20 steps per second is smooth for a slow pulse, requestAnimationFrame pauses in hidden tabs
    setTimeout(() => requestAnimationFrame(animateIdentGlow), 50);
}

/** Adds, resizes or removes the glow of an aircraft, call whenever its marker is updated. */
function updateIdentGlow(plane) {
    if (!identGlow || !identGlowLayer || heatmap || plane.spi != 1 || !plane.markerDrawn || !plane.olPoint || !plane.shape) {
        removeIdentGlow(plane);
        return;
    }
    if (!plane.identGlow) {
        plane.identGlow = new ol.Feature(plane.olPoint);
        identGlowFeatures.addFeature(plane.identGlow);
    }
    const size = 1.2 * plane.scale * Math.max(plane.shape.w, plane.shape.h);
    if (plane.identGlow.size != size) {
        plane.identGlow.size = size;
        identGlowImage = identGlowImage || createIdentGlowImage();
        plane.identGlow.setStyle(new ol.style.Style({
            image: new ol.style.Icon({
                img: identGlowImage,
                size: [identGlowSize, identGlowSize],
                scale: size / identGlowSize,
            }),
        }));
    }
    if (!identGlowRunning) {
        identGlowRunning = true;
        animateIdentGlow();
    }
}

function removeIdentGlow(plane) {
    if (!plane.identGlow)
        return;
    identGlowFeatures.removeFeature(plane.identGlow);
    delete plane.identGlow;
}
