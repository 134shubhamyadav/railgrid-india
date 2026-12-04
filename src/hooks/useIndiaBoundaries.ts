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
    coordinates: any;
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
    coordinates: any;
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

let cachedBoundaries: IndiaBoundariesGeoJson | null = null;
let inflightBoundariesPromise: Promise<IndiaBoundariesGeoJson | null> | null = null;

let cachedDistricts: IndiaDistrictsGeoJson | null = null;
let inflightDistrictsPromise: Promise<IndiaDistrictsGeoJson | null> | null = null;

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
