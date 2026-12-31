import { useEffect, useState } from 'react';

export interface IndiaStateFeature {
  type: 'Feature';
  properties: {
    state_name: string;
    state_code: string;
    primary_zones: string[];
    label_lat: number;
    label_lng: number;
    station_count: number;
  };
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
}

export interface IndiaBoundariesGeoJson {
  type: 'FeatureCollection';
  metadata?: {
    title: string;
    entities_count: number;
    generated_at: string;
  };
  features: IndiaStateFeature[];
}

export interface IndiaDistrictFeature {
  type: 'Feature';
  properties: {
    district_name: string;
    state_name: string;
    label_lat: number;
    label_lng: number;
  };
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
}

export interface IndiaDistrictsGeoJson {
  type: 'FeatureCollection';
  metadata?: {
    source: string;
    state_count: number;
    district_count: number;
    generated_at: string;
  };
  features: IndiaDistrictFeature[];
}

export interface IndiaRailLinkFeature {
  type: 'Feature';
  properties: {
    from_code: string;
    to_code: string;
    combined_trains: number;
    geometry_provenance?: string;
  };
  geometry: {
    type: 'LineString';
    coordinates: Array<[number, number]>;
  };
}

export interface IndiaRailNetworkGeoJson {
  type: 'FeatureCollection';
  name?: string;
  disclaimer?: string;
  features: IndiaRailLinkFeature[];
}

export interface OsmTrackFeature {
  type: 'Feature';
  properties: {
    osm_id: number;
    name?: string | null;
    electrified?: string | null;
    gauge?: string | null;
    usage?: string;
    physical_track_verified?: boolean;
    source?: string;
  };
  geometry: {
    type: 'LineString';
    coordinates: Array<[number, number]>;
  };
}

export interface OsmTracksGeoJson {
  type: 'FeatureCollection';
  name?: string;
  attribution?: string;
  physical_track_verified?: boolean;
  feature_count?: number;
  features: OsmTrackFeature[];
}

let cachedBoundaries: IndiaBoundariesGeoJson | null = null;
let inflightBoundariesPromise: Promise<IndiaBoundariesGeoJson | null> | null = null;

let cachedDistricts: IndiaDistrictsGeoJson | null = null;
let inflightDistrictsPromise: Promise<IndiaDistrictsGeoJson | null> | null = null;

let cachedRailNetwork: IndiaRailNetworkGeoJson | null = null;
let inflightRailNetworkPromise: Promise<IndiaRailNetworkGeoJson | null> | null = null;

let cachedOsmTracks: OsmTracksGeoJson | null = null;
let inflightOsmTracksPromise: Promise<OsmTracksGeoJson | null> | null = null;

export function fetchIndiaBoundaries(): Promise<IndiaBoundariesGeoJson | null> {
  if (cachedBoundaries) return Promise.resolve(cachedBoundaries);
  if (inflightBoundariesPromise) return inflightBoundariesPromise;

  inflightBoundariesPromise = fetch('/api/geo/india-boundaries')
    .then((res) => (res.ok ? res.json() : null))
    .then((json: IndiaBoundariesGeoJson | null) => {
      if (json && Array.isArray(json.features)) {
        cachedBoundaries = json;
      }
      return cachedBoundaries;
    })
    .catch(() => null)
    .finally(() => {
      inflightBoundariesPromise = null;
    });

  return inflightBoundariesPromise;
}

export function fetchIndiaDistricts(): Promise<IndiaDistrictsGeoJson | null> {
  if (cachedDistricts) return Promise.resolve(cachedDistricts);
  if (inflightDistrictsPromise) return inflightDistrictsPromise;

  inflightDistrictsPromise = fetch('/api/geo/india-districts')
    .then((res) => (res.ok ? res.json() : null))
    .then((json: IndiaDistrictsGeoJson | null) => {
      if (json && Array.isArray(json.features)) {
        cachedDistricts = json;
      }
      return cachedDistricts;
    })
    .catch(() => null)
    .finally(() => {
      inflightDistrictsPromise = null;
    });

  return inflightDistrictsPromise;
}

export function fetchIndiaRailNetwork(): Promise<IndiaRailNetworkGeoJson | null> {
  if (cachedRailNetwork) return Promise.resolve(cachedRailNetwork);
  if (inflightRailNetworkPromise) return inflightRailNetworkPromise;

  inflightRailNetworkPromise = fetch('/api/geo/india-rail-network')
    .then((res) => (res.ok ? res.json() : null))
    .then((json: IndiaRailNetworkGeoJson | null) => {
      if (json && Array.isArray(json.features)) {
        cachedRailNetwork = json;
      }
      return cachedRailNetwork;
    })
    .catch(() => null)
    .finally(() => {
      inflightRailNetworkPromise = null;
    });

  return inflightRailNetworkPromise;
}

export function useIndiaBoundaries(): IndiaBoundariesGeoJson | null {
  const [data, setData] = useState<IndiaBoundariesGeoJson | null>(cachedBoundaries);

  useEffect(() => {
    if (cachedBoundaries) {
      setData(cachedBoundaries);
      return;
    }
    let cancelled = false;
    fetchIndiaBoundaries().then((geo) => {
      if (!cancelled && geo) setData(geo);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return data;
}

export function useIndiaDistricts(enabled = true): IndiaDistrictsGeoJson | null {
  const [data, setData] = useState<IndiaDistrictsGeoJson | null>(cachedDistricts);

  useEffect(() => {
    if (!enabled) return;
    if (cachedDistricts) {
      setData(cachedDistricts);
      return;
    }
    let cancelled = false;
    fetchIndiaDistricts().then((geo) => {
      if (!cancelled && geo) setData(geo);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return data;
}

export function useIndiaRailNetwork(enabled = true): IndiaRailNetworkGeoJson | null {
  const [data, setData] = useState<IndiaRailNetworkGeoJson | null>(cachedRailNetwork);

  useEffect(() => {
    if (!enabled) return;
    if (cachedRailNetwork) {
      setData(cachedRailNetwork);
      return;
    }
    let cancelled = false;
    fetchIndiaRailNetwork().then((geo) => {
      if (!cancelled && geo) setData(geo);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return data;
}

export function fetchOsmTracks(): Promise<OsmTracksGeoJson | null> {
  if (cachedOsmTracks) return Promise.resolve(cachedOsmTracks);
  if (inflightOsmTracksPromise) return inflightOsmTracksPromise;

  inflightOsmTracksPromise = fetch('/api/geo/osm-tracks')
    .then((res) => (res.ok ? res.json() : null))
    .then((json: OsmTracksGeoJson | null) => {
      if (json && Array.isArray(json.features)) {
        cachedOsmTracks = json;
      }
      return cachedOsmTracks;
    })
    .catch(() => null)
    .finally(() => {
      inflightOsmTracksPromise = null;
    });

  return inflightOsmTracksPromise;
}

export function useOsmTracks(enabled = false): OsmTracksGeoJson | null {
  const [data, setData] = useState<OsmTracksGeoJson | null>(cachedOsmTracks);

  useEffect(() => {
    if (!enabled) return;
    if (cachedOsmTracks) {
      setData(cachedOsmTracks);
      return;
    }
    let cancelled = false;
    fetchOsmTracks().then((geo) => {
      if (!cancelled && geo) setData(geo);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return data;
}
