"use strict";
// Optional feature packs (seasonal aircraft, icons, photos and feature flags), loaded from
// FeaturesUrl. Packs only supply data, retar shows it like data for any other aircraft.
// `features` stays null when FeaturesUrl is empty or can't be loaded.

let features = null;
// ?ff= / ?ffTime= previews, read now because the address bar is rewritten during startup.
const featuresSearch = window.location.search;

/** The preview options, so a reload keeps them. */
function featurePreviewParams() {
    if (!FeaturesUrl)
        return '';
    const params = new URLSearchParams(featuresSearch);
    return ['ff', 'ffTime'].filter(key => params.has(key))
        .map(key => key + '=' + encodeURIComponent(params.get(key))).join('&');
}

function startFeatures() {
    if (!FeaturesUrl)
        return;
    const base = new URL(FeaturesUrl.replace(/\/*$/, '/'), document.baseURI);
    import(new URL('loader.js', base).href)
        .then(loader => loader.start({ search: featuresSearch }))
        .then(started => {
            features = started;
            // Aircraft that are already drawn may get a different icon.
            if (g.firstFetchDone)
                refresh(true);
            // An aircraft from the page link was selected before its trace was available.
            if (SelectedPlane && features.trace(SelectedPlane.icao))
                getTrace(SelectedPlane, SelectedPlane.icao, {});
        })
        .catch(error => console.warn('Feature packs unavailable:', error));
}

/** Add the packs' virtual aircraft to live data. They never show up in replay or history. */
function processFeatureAircraft() {
    if (!features || replay || showTrace || heatmap || pTracks)
        return;
    for (const ac of features.aircraft()) {
        processAircraft(ac);
        g.planes[ac.hex] && setFeatureCountry(g.planes[ac.hex], ac.country);
    }
}

function setFeatureCountry(plane, country) {
    if (!country)
        return;
    plane.country = country.name;
    plane.flagUrl = country.flag;
}

/** Select pack aircraft matching a search, also ones that aren't flying any more. */
function selectFeatureAircraft(query) {
    const found = features ? features.search(query) : [];
    for (const ac of found)
        selectPlaneByHex(ac.hex, {noDeselect: true, follow: true});
    return found.length;
}

/** Icon from a pack as { name, scale }, or null for the normal icon. */
function featureIcon(aircraft) {
    const icon = features && features.iconFor(aircraft);
    if (!icon)
        return null;
    // No id: the shape isn't part of sprites.png, see hasSprite()
    if (!shapes[icon.name] && icon.shape)
        shapes[icon.name] = Object.assign({}, icon.shape, { name: icon.name });
    return shapes[icon.name] ? icon : null;
}

function featureMedia(plane) {
    return (features && features.mediaFor({ registration: plane.registration })) || {};
}

/** The aircraft whose long pack icon (shape.hit) is within `radius` of a map pixel, or null. */
function featureIconAtPixel(pixel, radius) {
    if (!features)
        return null;
    for (const plane of g.planesOrdered) {
        const hit = plane.shape && plane.shape.hit;
        if (!hit || !plane.markerDrawn || !plane.position)
            continue;
        const center = OLMap.getPixelFromCoordinate(plane.olPoint.getCoordinates());
        if (!center)
            continue;
        const angle = (plane.shape.noRotate ? 0 : plane.rotation * Math.PI / 180) + g.mapOrientation;
        const dx = pixel[0] - center[0];
        const dy = pixel[1] - center[1];
        const along = dx * Math.sin(angle) - dy * Math.cos(angle);
        const across = dx * Math.cos(angle) + dy * Math.sin(angle);
        const beyond = Math.max(along - hit.ahead * plane.scale, -hit.behind * plane.scale - along, 0);
        if (across ** 2 + beyond ** 2 < radius ** 2)
            return { hex: plane.icao };
    }
    return null;
}
