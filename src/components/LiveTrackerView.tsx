import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Search,
  RefreshCw,
  Navigation,
  Square,
  Layers,
  Eye,
  EyeOff,
  Maximize2,
  Crosshair,
  ExternalLink,
  Clock,
  Radio,
  Map as MapIcon,
  Grid2x2,
  AlertTriangle
} from 'lucide-react';
import { formatMinutes } from '../types/railway';
import {
  useIndiaBoundaries,
  useIndiaDistricts,
  useIndiaRailNetwork
} from '../hooks/useIndiaBoundaries';
import { OperatingDaysStrip } from './OperatingDaysStrip';

interface LiveStopState {
  idx: number;
  code: string;
  name: string;
  arr: string | null;
  dep: string | null;
  day: number;
  halt: number | null;
  latitude: number | null;
  longitude: number | null;
  state: 'PASSED' | 'CURRENT' | 'NEXT' | 'UPCOMING';
}

interface LiveTrackResponse {
  tracking_mode: 'LIVE_API_TRACKING' | 'SCHEDULED_ESTIMATE';
  is_live_telemetry?: boolean;
  telemetry_mode?: string;
  simulation_notice?: string | null;
  start_day_offset: number;
  train: {
    train_number: string;
    train_name: string;
    train_type: string;
    train_status: string;
    origin_code: string;
    origin_name: string;
    destination_code: string;
    destination_name: string;
    total_distance_km: number | null;
    total_travel_mins: number | null;
    operating_days: string[];
    operating_days_status?: string | null;
    frequency_hint?: string | null;
    schedule_completeness?: string | null;
    verification_status: string;
  };
  position: {
    ist: {
      iso_ist: string;
      date_ist: string;
      time_ist: string;
      minutes_since_midnight: number;
    };
    phase: 'NOT_YET_DEPARTED' | 'AT_HALT' | 'IN_TRANSIT' | 'COMPLETED' | 'TIMETABLE_UNAVAILABLE';
    progress_percent: number;
    segment_progress_percent: number;
    current_coordinate: [number, number] | null;
    split_vertex_index: number;
    last_stop: LiveStopState | null;
    next_stop: LiveStopState | null;
    eta_next_stop_mins: number | null;
    nearest_passing_node: {
      code: string;
      name: string;
      status: string;
      pass: string | null;
    } | null;
    stop_states: LiveStopState[];
  };
  live_api: {
    provider_configured: boolean;
    provider_live: boolean;
    delay_mins: number;
    status_message: string | null;
    current_station_code: string | null;
    current_station_name: string | null;
    provider_host: string | null;
    updated_at: string | null;
    error: string | null;
  };
  ntes_verify_url: string;
  rail_path: {
    geometry_source: string;
    vertex_count: number;
    path_coordinates: Array<[number, number]>;
    stops: Array<{
      seq: number;
      code: string;
      name: string;
      arr: string | null;
      dep: string | null;
      day: number;
      halt: number | null;
      latitude: number | null;
      longitude: number | null;
    }>;
    passing_stations: Array<{
      code: string;
      name: string;
      section: string;
      confidence: string;
      latitude: number;
      longitude: number;
    }>;
  };
}

interface GpsSnapResponse {
  mode: 'ONBOARD_PASSENGER_GPS';
  ist_time: string;
  raw_gps: { latitude: number; longitude: number; accuracy_meters: number | null };
  snapped_coordinate: [number, number];
  snapped_vertex_index: number;
  off_track_km: number;
  on_corridor: boolean;
  off_corridor_notice: string | null;
  progress_percent: number;
  gps_speed_kmh: number | null;
  nearest_corridor_station: {
    code: string;
    name: string;
    status: string;
    distance_km: number;
  } | null;
  prev_scheduled_halt: { code: string; name: string; dep: string | null } | null;
  next_scheduled_halt: { code: string; name: string; arr: string | null } | null;
  distance_to_next_halt_km: number | null;
  schedule_variance_mins: number | null;
}

interface LiveTrackerViewProps {
  initialTrainNumber?: string | null;
  onInspectStation: (code: string) => void;
  onInspectTrain: (trainNumber: string) => void;
}

const QUICK_TRACK_TRAINS = [
  { num: '12951', label: '12951 Tejas Rajdhani' },
  { num: '22436', label: '22436 Vande Bharat' },
  { num: '20901', label: '20901 MMCT-GNC VB' },
  { num: '27575', label: '27575 VB Sleeper' },
  { num: '90011', label: '90011 Mumbai WR Local' },
  { num: '37211', label: '37211 Kolkata ER Local' },
  { num: '99801', label: '99801 Pune-LNL Local' }
];

function getFormattedIstClock(): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).format(new Date());
  } catch {
    const d = new Date(Date.now() + 330 * 60 * 1000);
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}`;
  }
}

function formatPhaseLabel(phase: LiveTrackResponse['position']['phase']): string {
  switch (phase) {
    case 'NOT_YET_DEPARTED':
      return 'Not Yet Departed';
    case 'AT_HALT':
      return 'At Scheduled Halt';
    case 'IN_TRANSIT':
      return 'In Transit (On Corridor)';
    case 'COMPLETED':
      return 'Journey Completed';
    default:
      return 'Timetable Unavailable';
  }
}

export const LiveTrackerView: React.FC<LiveTrackerViewProps> = ({
  initialTrainNumber,
  onInspectStation,
  onInspectTrain
}) => {
  const [inputTrain, setInputTrain] = useState(initialTrainNumber || '');
  const [activeTrainNumber, setActiveTrainNumber] = useState(initialTrainNumber || '');
  const [startDay, setStartDay] = useState<0 | 1 | 2>(0);
  const [istClock, setIstClock] = useState<string>(getFormattedIstClock());

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveData, setLiveData] = useState<LiveTrackResponse | null>(null);

  // Mode 2: On-board Passenger GPS state
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsData, setGpsData] = useState<GpsSnapResponse | null>(null);
  const watchIdRef = useRef<number | null>(null);

  // Leaflet map refs & layers
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const corridorLayerRef = useRef<L.LayerGroup | null>(null);
  const passingLayerRef = useRef<L.LayerGroup | null>(null);
  const gpsLayerRef = useRef<L.LayerGroup | null>(null);
  const bordersLayerRef = useRef<L.GeoJSON | null>(null);
  const districtsLayerRef = useRef<L.GeoJSON | null>(null);
  const railNetworkLayerRef = useRef<L.GeoJSON | null>(null);
  const boundsRef = useRef<L.LatLngBounds | null>(null);
  const hasFittedTrainRef = useRef<string | null>(null);

  const indiaBoundaries = useIndiaBoundaries();
  const [showIndiaBorders, setShowIndiaBorders] = useState(true);
  const [showDistrictBorders, setShowDistrictBorders] = useState(false);
  const indiaDistricts = useIndiaDistricts(showDistrictBorders);
  const [showRailTiles, setShowRailTiles] = useState(true);
  const indiaRailNetwork = useIndiaRailNetwork(showRailTiles);
  const [showPassingNodes, setShowPassingNodes] = useState(false);

  // Sync external navigation target
  useEffect(() => {
    if (initialTrainNumber) {
      setInputTrain(initialTrainNumber);
      setActiveTrainNumber(initialTrainNumber);
    }
  }, [initialTrainNumber]);

  // Live IST clock ticking every second
  useEffect(() => {
    const timer = setInterval(() => {
      setIstClock(getFormattedIstClock());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch Mode 1 + Mode 3 live status
  const fetchLiveStatus = useCallback(async (tNum: string, dayOffset: number, silent = false) => {
    const clean = tNum.trim();
    if (!clean) return;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/live/${encodeURIComponent(clean)}?startDay=${dayOffset}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || `Unable to load tracking data for train ${clean}.`);
        setLiveData(null);
      } else {
        setLiveData(json);
      }
    } catch {
      setError('Unable to reach live tracking service.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeTrainNumber.trim()) {
      setLiveData(null);
      setError(null);
      return;
    }
    fetchLiveStatus(activeTrainNumber, startDay, false);
    const interval = setInterval(() => {
      fetchLiveStatus(activeTrainNumber, startDay, true);
    }, 20000);
    return () => clearInterval(interval);
  }, [activeTrainNumber, startDay, fetchLiveStatus]);

  // Stop GPS tracking helper
  const stopGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsActive(false);
    setGpsStatusText(null);
  }, []);

  // Clean up GPS watch on unmount or train switch
  useEffect(() => {
    setGpsData(null);
    setGpsError(null);
    stopGpsWatch();
    return () => {
      stopGpsWatch();
    };
  }, [activeTrainNumber, startDay, stopGpsWatch]);

  const startGpsWatch = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Browser Geolocation API is not supported on this device.');
      return;
    }
    setGpsError(null);
    setGpsActive(true);
    setGpsStatusText('Acquiring satellite GPS lock...');

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const { latitude, longitude, accuracy, speed } = pos.coords;
        setGpsStatusText(`GPS lock active (±${Math.round(accuracy || 0)} m)`);
        try {
          const res = await fetch('/api/live/gps-snap', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              trainNumber: activeTrainNumber,
              latitude,
              longitude,
              accuracyMeters: accuracy,
              speedMps: speed,
              startDay
            })
          });
          const json = await res.json();
          if (!res.ok) {
            setGpsError(json.error || 'Could not snap GPS position to corridor.');
          } else {
            setGpsError(null);
            setGpsData(json);
          }
        } catch {
          setGpsError('Failed to send GPS fix to corridor-snapping endpoint.');
        }
      },
      (geoErr) => {
        const msg =
          geoErr.code === 1
            ? 'Location permission denied. Allow browser location access to use On-Board GPS mode.'
            : geoErr.code === 2
              ? 'GPS position unavailable from device hardware.'
              : 'GPS fix request timed out.';
        setGpsError(msg);
        stopGpsWatch();
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000
      }
    );
  };

  // Initialize India-locked Leaflet vector canvas once (zero third-party watermarks or foreign rail clutter)
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    const indiaBounds = L.latLngBounds([5.5, 66.5], [37.8, 98.5]);
    const map = L.map(container, {
      center: [22.3, 79.2],
      zoom: 5,
      minZoom: 4,
      maxZoom: 14,
      maxBounds: indiaBounds,
      maxBoundsViscosity: 0.9,
      zoomControl: true,
      scrollWheelZoom: true,
      preferCanvas: true
    });

    map.createPane('indiaLandPane');
    map.getPane('indiaLandPane')!.style.zIndex = '340';
    map.createPane('districtsPane');
    map.getPane('districtsPane')!.style.zIndex = '360';
    map.createPane('railNetPane');
    map.getPane('railNetPane')!.style.zIndex = '385';

    corridorLayerRef.current = L.layerGroup().addTo(map);
    passingLayerRef.current = L.layerGroup().addTo(map);
    gpsLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    map.fitBounds(L.latLngBounds([6.5, 67.8], [37.2, 97.6]), { padding: [14, 14], animate: false });

    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          map.invalidateSize({ animate: false });
        })
      : null;
    ro?.observe(container);

    const initTimer = setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 120);

    return () => {
      clearTimeout(initTimer);
      ro?.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      corridorLayerRef.current = null;
      passingLayerRef.current = null;
      gpsLayerRef.current = null;
      bordersLayerRef.current = null;
      railNetworkLayerRef.current = null;
    };
  }, []);

  // Render & toggle detailed 36-State & Union Territory India administrative borders
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (bordersLayerRef.current) {
      if (map.hasLayer(bordersLayerRef.current)) map.removeLayer(bordersLayerRef.current);
      bordersLayerRef.current = null;
    }

    if (!showIndiaBorders || !indiaBoundaries) return;

    const geoLayer = L.geoJSON(indiaBoundaries as any, {
      pane: 'indiaLandPane',
      style: {
        color: '#5a6175',
        weight: 1.25,
        opacity: 0.85,
        fillColor: '#131620',
        fillOpacity: 0.94
      },
      onEachFeature: (feature: any, layer: L.Layer) => {
        const p = feature?.properties;
        if (!p) return;
        const zoneText = p.primary_zones?.length ? ` · Zones: ${p.primary_zones.join(', ')}` : '';
        layer.bindTooltip(
          `${p.state_name} (${p.state_code})${zoneText} · ${p.station_count || 0} stations`,
          { sticky: true, direction: 'auto', opacity: 0.92 }
        );
        layer.on({
          mouseover: (e: any) => {
            e.target.setStyle({ weight: 2.0, color: '#e3c28d', fillColor: '#1b1f2d', fillOpacity: 0.96 });
          },
          mouseout: (e: any) => {
            geoLayer.resetStyle(e.target);
          }
        });
      }
    });
    geoLayer.addTo(map);
    bordersLayerRef.current = geoLayer;

    return () => {
      if (bordersLayerRef.current && map.hasLayer(bordersLayerRef.current)) {
        map.removeLayer(bordersLayerRef.current);
      }
    };
  }, [indiaBoundaries, showIndiaBorders]);

  // Render & toggle 737 Indian Districts GeoJSON borders
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (districtsLayerRef.current) {
      if (map.hasLayer(districtsLayerRef.current)) map.removeLayer(districtsLayerRef.current);
      districtsLayerRef.current = null;
    }

    if (!showDistrictBorders || !indiaDistricts?.features?.length) return;

    const renderer = L.canvas({ padding: 0.4 });
    const distLayer = L.geoJSON(indiaDistricts as any, {
      pane: 'districtsPane',
      style: {
        renderer,
        color: '#64748b',
        weight: 0.65,
        opacity: 0.45,
        dashArray: '2, 2',
        fillColor: '#1a1e2b',
        fillOpacity: 0.18
      },
      onEachFeature: (feature: any, layer: L.Layer) => {
        const p = feature?.properties;
        if (!p) return;
        layer.bindTooltip(`${p.district_name}, ${p.state_name}`, { sticky: true, direction: 'top', opacity: 0.92 });
        layer.on({
          mouseover: (e: any) => e.target.setStyle({ weight: 1.4, color: '#e3c28d', fillOpacity: 0.25 }),
          mouseout: (e: any) => distLayer.resetStyle(e.target)
        });
      }
    });
    distLayer.addTo(map);
    districtsLayerRef.current = distLayer;

    return () => {
      if (districtsLayerRef.current && map.hasLayer(districtsLayerRef.current)) {
        map.removeLayer(districtsLayerRef.current);
      }
    };
  }, [indiaDistricts, showDistrictBorders]);

  // Render India-only railway network corridor links (18,288 segments strictly inside India)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (railNetworkLayerRef.current) {
      if (map.hasLayer(railNetworkLayerRef.current)) map.removeLayer(railNetworkLayerRef.current);
      railNetworkLayerRef.current = null;
    }

    if (!showRailTiles || !indiaRailNetwork?.features?.length) return;

    const renderer = L.canvas({ pane: 'railNetPane', padding: 0.4 });
    const railLayer = L.geoJSON(indiaRailNetwork as any, {
      pane: 'railNetPane',
      interactive: false,
      style: (feature: any) => {
        const trains = Number(feature?.properties?.combined_trains || 0);
        const isTrunk = trains >= 45;
        return {
          renderer,
          color: '#e3c28d',
          weight: isTrunk ? 1.15 : 0.65,
          opacity: isTrunk ? 0.36 : 0.16
        };
      }
    });
    railLayer.addTo(map);
    railNetworkLayerRef.current = railLayer;

    return () => {
      if (railNetworkLayerRef.current && map.hasLayer(railNetworkLayerRef.current)) {
        map.removeLayer(railNetworkLayerRef.current);
      }
    };
  }, [indiaRailNetwork, showRailTiles]);

  // Render corridor, completed/remaining track segments, stops, passing nodes, and train marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    const corridorGroup = corridorLayerRef.current;
    const passingGroup = passingLayerRef.current;
    if (!map || !corridorGroup || !passingGroup) return;

    corridorGroup.clearLayers();
    passingGroup.clearLayers();
    boundsRef.current = null;
    if (!liveData) return;

    const coords = liveData.rail_path.path_coordinates || [];
    const splitIdx = Math.max(0, Math.min(coords.length - 1, liveData.position.split_vertex_index || 0));
    const allLatLngs: L.LatLngExpression[] = [];

    if (coords.length >= 2) {
      // Crisp white casing for contrast over India rail network lines
      L.polyline(coords, {
        color: '#ffffff',
        weight: 6.5,
        opacity: 0.9,
        lineJoin: 'round',
        lineCap: 'round'
      }).addTo(corridorGroup);

      if (liveData.position.phase === 'COMPLETED') {
        // Entire journey completed: solid emerald corridor
        L.polyline(coords, {
          color: '#059669',
          weight: 4,
          opacity: 0.95,
          lineJoin: 'round',
          lineCap: 'round'
        }).addTo(corridorGroup);
      } else {
        // Completed corridor portion (emerald)
        if (splitIdx >= 1 || liveData.position.progress_percent > 0) {
          const completedCoords = coords.slice(0, splitIdx + 1);
          if (liveData.position.current_coordinate) {
            completedCoords.push(liveData.position.current_coordinate);
          }
          if (completedCoords.length >= 2) {
            L.polyline(completedCoords, {
              color: '#059669',
              weight: 4,
              opacity: 0.95,
              lineJoin: 'round',
              lineCap: 'round'
            }).addTo(corridorGroup);
          }
        }

        // Remaining corridor portion (royal blue)
        const remainingCoords =
          liveData.position.current_coordinate && splitIdx < coords.length - 1
            ? [liveData.position.current_coordinate, ...coords.slice(splitIdx + 1)]
            : coords.slice(splitIdx);
        if (remainingCoords.length >= 2) {
          L.polyline(remainingCoords, {
            color: '#e3c28d',
            weight: 3.5,
            opacity: 0.92,
            dashArray: liveData.position.phase === 'NOT_YET_DEPARTED' ? '6 6' : undefined,
            lineJoin: 'round',
            lineCap: 'round'
          }).addTo(corridorGroup);
        }
      }

      coords.forEach((pt) => allLatLngs.push(pt));
    }

    // Scheduled stop markers with rich popups & crisp origin/destination labels
    liveData.position.stop_states.forEach((st, idx) => {
      if (st.latitude === null || st.longitude === null) return;
      const pos: [number, number] = [st.latitude, st.longitude];
      allLatLngs.push(pos);

      const isOrigin = idx === 0;
      const isDest = idx === liveData.position.stop_states.length - 1;
      const fillColor =
        st.state === 'CURRENT'
          ? '#d97706'
          : isOrigin
            ? '#15803d'
            : isDest
              ? '#b91c1c'
              : st.state === 'PASSED'
                ? '#059669'
                : '#ffffff';
      const strokeColor =
        isOrigin || isDest || st.state === 'CURRENT'
          ? '#ffffff'
          : st.state === 'PASSED'
            ? '#047857'
            : '#1d4ed8';

      const marker = L.circleMarker(pos, {
        radius: isOrigin || isDest || st.state === 'CURRENT' ? 7.5 : 4.5,
        fillColor,
        color: strokeColor,
        weight: isOrigin || isDest || st.state === 'CURRENT' ? 2.5 : 2,
        fillOpacity: 1
      }).addTo(corridorGroup);

      marker.bindPopup(
        `<div style="font-family:'DM Sans',sans-serif;min-width:190px;font-size:12px;color:#f5f3ef;">
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#e3c28d;font-weight:600;">
            ${st.code} · ${st.state}
          </div>
          <div style="font-weight:600;margin-top:2px;">${st.name}</div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:rgba(245,243,239,0.68);margin-top:4px;">
            Arr: ${st.arr || '--'} · Dep: ${st.dep || '--'}${st.halt !== null ? ` · Halt ${st.halt}m` : ''}
          </div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:10px;color:rgba(245,243,239,0.52);margin-top:3px;">
            ${st.latitude.toFixed(5)}°N, ${st.longitude.toFixed(5)}°E · Day +${st.day}
          </div>
        </div>`
      );

      if (isOrigin || isDest) {
        marker.bindTooltip(`${st.code} · ${st.name}`, {
          permanent: true,
          direction: 'top',
          offset: [0, -8],
          className: 'railgrid-leaflet-label'
        });
      } else {
        marker.bindTooltip(
          `${st.code} · ${st.name} (${st.arr || st.dep || '--'}) · ${st.state}`,
          { direction: 'top', offset: [0, -6] }
        );
      }

      marker.on('dblclick', () => onInspectStation(st.code));
    });

    // Active Train Marker (Mode 1 / Mode 3)
    if (liveData.position.current_coordinate) {
      const [tLat, tLng] = liveData.position.current_coordinate;
      allLatLngs.push([tLat, tLng]);
      const trainIcon = L.divIcon({
        className: 'railgrid-live-train-icon',
        html: `<div style="background:#0f172a;color:#ffffff;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:700;padding:3px 8px;border-radius:4px;border:2px solid #ffffff;box-shadow:0 2px 8px rgba(15,23,42,0.4);white-space:nowrap;display:inline-flex;align-items:center;gap:4px;"><span>${liveData.train.train_number}</span></div>`,
        iconSize: [64, 24],
        iconAnchor: [32, 12]
      });
      const activeMarker = L.marker([tLat, tLng], { icon: trainIcon, zIndexOffset: 900 }).addTo(corridorGroup);
      activeMarker.bindPopup(
        `<div style="font-family:'DM Sans',sans-serif;font-size:12px;min-width:190px;color:#f5f3ef;">
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#e3c28d;font-weight:600;">
            ${liveData.train.train_number} · ${liveData.tracking_mode === 'LIVE_API_TRACKING' ? 'LIVE API' : 'SCHEDULED IST'}
          </div>
          <div style="font-weight:600;margin-top:2px;">${liveData.train.train_name}</div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:rgba(245,243,239,0.68);margin-top:4px;">
            ${formatPhaseLabel(liveData.position.phase)} · ${liveData.position.progress_percent}%
          </div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:10px;color:rgba(245,243,239,0.52);margin-top:2px;">
            ${tLat.toFixed(5)}°N, ${tLng.toFixed(5)}°E
          </div>
        </div>`
      );
    }

    // Optional Passing-Through Station markers
    if (showPassingNodes && liveData.rail_path.passing_stations.length > 0) {
      liveData.rail_path.passing_stations.forEach((ps) => {
        const pm = L.circleMarker([ps.latitude, ps.longitude], {
          radius: 3,
          fillColor: '#131419',
          color: '#64748b',
          weight: 1.5,
          fillOpacity: 0.9
        }).addTo(passingGroup);
        pm.bindTooltip(`${ps.code} ${ps.name} — Passing Through (${ps.section})`, {
          direction: 'top',
          offset: [0, -4]
        });
      });
    }

    if (allLatLngs.length > 0) {
      const bounds = L.latLngBounds(allLatLngs);
      boundsRef.current = bounds;
      const trainKey = `${liveData.train.train_number}-${liveData.start_day_offset}`;
      if (hasFittedTrainRef.current !== trainKey) {
        hasFittedTrainRef.current = trainKey;
        map.invalidateSize({ animate: false });
        map.fitBounds(bounds, { padding: [44, 44], maxZoom: 12 });
      }
    }
  }, [liveData, showPassingNodes, onInspectStation]);

  // Render Mode 2 Passenger GPS Marker & Snap Vector
  useEffect(() => {
    const gpsGroup = gpsLayerRef.current;
    if (!gpsGroup) return;
    gpsGroup.clearLayers();
    if (!gpsData) return;

    const rawPt: [number, number] = [gpsData.raw_gps.latitude, gpsData.raw_gps.longitude];
    const snapPt: [number, number] = gpsData.snapped_coordinate;

    // Dashed snap line from raw GPS fix to nearest rail corridor vertex
    L.polyline([rawPt, snapPt], {
      color: '#d97706',
      weight: 2,
      dashArray: '5 5',
      opacity: 0.9
    }).addTo(gpsGroup);

    // Snapped rail track marker
    L.circleMarker(snapPt, {
      radius: 6,
      fillColor: '#d97706',
      color: '#ffffff',
      weight: 2,
      fillOpacity: 1
    })
      .bindTooltip(`Snapped Rail Position (${gpsData.progress_percent}% · ${gpsData.off_track_km} km offset)`, {
        direction: 'top'
      })
      .addTo(gpsGroup);

    // Raw passenger device GPS marker
    L.circleMarker(rawPt, {
      radius: 7,
      fillColor: '#0284c7',
      color: '#ffffff',
      weight: 2.5,
      fillOpacity: 1
    })
      .bindTooltip(
        `Your Live GPS (${rawPt[0].toFixed(4)}°N, ${rawPt[1].toFixed(4)}°E${gpsData.gps_speed_kmh !== null ? ` · ${gpsData.gps_speed_kmh} km/h` : ''})`,
        { direction: 'top' }
      )
      .addTo(gpsGroup);
  }, [gpsData]);

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputTrain.trim();
    if (!cleaned) return;
    hasFittedTrainRef.current = null;
    setActiveTrainNumber(cleaned);
  };

  const handleSelectQuickTrain = (num: string) => {
    setInputTrain(num);
    hasFittedTrainRef.current = null;
    setActiveTrainNumber(num);
  };

  const centerOnActiveTrain = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const coord = gpsData?.snapped_coordinate || liveData?.position.current_coordinate;
    if (coord) {
      map.invalidateSize({ animate: false });
      map.setView(coord, Math.max(map.getZoom(), 9), { animate: true });
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="pb-4 border-b border-white/[0.10] flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#f5f3ef]">
            Live Train Tracker — 3 Free Tracking Modes
          </h1>
          <p className="mt-1 text-sm text-[#f5f3ef]/62">
            Combines Scheduled Real-Time IST corridor interpolation, On-Board Passenger GPS track snapping, and an optional
            server-side Live Delay API proxy with direct NTES verification. Zero fabricated delays.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#f5f3ef]/62">
          <Clock className="w-4 h-4 text-[#f5f3ef]/38" />
          <span>IST (Asia/Kolkata):</span>
          <span className="text-sm font-semibold text-[#f5f3ef]">{istClock}</span>
        </div>
      </div>

      {/* Search & Departure Day Toolbar */}
      <form
        onSubmit={handleTrackSubmit}
        className="hg-glass-flat rounded-2xl p-4 space-y-3"
      >
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-medium text-[#f5f3ef]/62 mb-1">Train Number</label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#f5f3ef]/38 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={inputTrain}
                onChange={(e) => setInputTrain(e.target.value)}
                placeholder="Enter 5-digit train number"
                className="w-full pl-9 pr-3 py-2 text-sm font-mono bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md focus:outline-none focus:border-[#e3c28d]/60"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#f5f3ef]/62 mb-1">Origin Departure Day</label>
            <div className="flex items-center gap-1 p-1 bg-white/[0.06] rounded-md">
              {(
                [
                  [0, 'Today'],
                  [1, 'Yesterday'],
                  [2, '2 Days Ago']
                ] as const
              ).map(([offset, label]) => (
                <button
                  key={offset}
                  type="button"
                  onClick={() => setStartDay(offset)}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    startDay === offset
                      ? 'bg-[#f3f0e8] text-[#17161a]'
                      : 'text-[#f5f3ef]/62 hover:text-[#f5f3ef]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium hg-paper-cta rounded-full transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Radio className="w-3.5 h-3.5" />
            {loading ? 'Loading...' : 'Track Train'}
          </button>

          <button
            type="button"
            onClick={() => fetchLiveStatus(activeTrainNumber, startDay, false)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md text-[#f5f3ef]/78 hover:bg-white/[0.03] transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Quick Verified Trains */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/[0.07] text-xs">
          <span className="text-[#f5f3ef]/38 mr-1">Quick Track:</span>
          {QUICK_TRACK_TRAINS.map((qt) => (
            <button
              key={qt.num}
              type="button"
              onClick={() => handleSelectQuickTrain(qt.num)}
              className={`px-2.5 py-1 font-mono text-[11px] rounded transition-colors whitespace-nowrap ${
                activeTrainNumber === qt.num
                  ? 'bg-[#f3f0e8] text-[#17161a]'
                  : 'bg-white/[0.06] text-[#f5f3ef]/78 hover:bg-white/[0.12]'
              }`}
            >
              {qt.label}
            </button>
          ))}
        </div>
      </form>

      {error && (
        <div className="hg-glass-flat rounded-2xl border-[#f08a6b]/35 p-4 text-sm text-[#f08a6b]">{error}</div>
      )}

      {!activeTrainNumber.trim() && !loading && (
        <div className="hg-glass-flat rounded-2xl p-5 text-xs text-[#f5f3ef]/62 flex flex-wrap items-center justify-between gap-2">
          <span>
            Enter a train number above or pick a corridor train below to trace its real-time IST progress across India&apos;s rail network.
          </span>
        </div>
      )}

      {liveData && (
        <>
          {/* Train Identity Banner */}
          <div className="hg-glass-flat rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#f5f3ef]/50">
                <span className="font-semibold text-[#e3c28d]">{liveData.train.train_number}</span>
                <span aria-hidden="true">·</span>
                <span>{liveData.train.train_type}</span>
                <span aria-hidden="true">·</span>
                <span className={liveData.train.train_status === 'ACTIVE' ? 'text-emerald-400 font-medium' : 'text-[#e3c28d]'}>
                  {liveData.train.train_status} ({liveData.train.verification_status})
                </span>
              </div>
              <h2 className="mt-1 font-serif text-xl font-normal tracking-tight text-[#f5f3ef]">
                {liveData.train.train_name}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-[#f5f3ef]/62">
                <span>
                  {liveData.train.origin_code} ({liveData.train.origin_name}) → {liveData.train.destination_code} ({liveData.train.destination_name})
                </span>
                {liveData.train.total_distance_km && <span>{liveData.train.total_distance_km} km</span>}
                {liveData.train.total_travel_mins && <span>{formatMinutes(liveData.train.total_travel_mins)}</span>}
              </div>
              <div className="mt-2">
                <OperatingDaysStrip
                  operatingDays={liveData.train.operating_days}
                  operatingDaysStatus={liveData.train.operating_days_status}
                  frequencyHint={liveData.train.frequency_hint}
                  showSourceLabel
                />
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onInspectTrain(liveData.train.train_number)}
                className="px-3 py-1.5 text-xs font-medium bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md text-[#f5f3ef]/78 hover:border-[#e3c28d]/60 hover:text-[#e3c28d] transition-colors whitespace-nowrap"
              >
                Full Timetable & Fares
              </button>
              <a
                href={liveData.ntes_verify_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium hg-paper-cta rounded-full transition-colors whitespace-nowrap"
              >
                Verify on Official NTES
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Strict Telemetry Disclosure Banner when Live API is not configured */}
          {liveData.tracking_mode !== 'LIVE_API_TRACKING' && (
            <div className="bg-[#e3c28d]/10 border border-[#e3c28d]/30 rounded-lg px-4 py-3 flex items-start gap-2.5 text-xs text-[#f5f3ef]">
              <AlertTriangle className="w-4 h-4 text-[#e3c28d] shrink-0 mt-0.5" />
              <div>
                <span className="font-mono font-semibold mr-1.5">SCHEDULED POSITION SIMULATION (NO LIVE NTES API CONNECTED):</span>
                <span>
                  {liveData.simulation_notice ||
                    'LIVE_RAIL_API_URL and LIVE_RAIL_API_KEY are not configured. Mode 1 displays timetable-interpolated IST position, NOT live GPS/NTES telemetry.'}
                </span>
              </div>
            </div>
          )}

          {/* 3 Honest Free Live-Tracking Mode Panels */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
            {/* Mode 1: Scheduled Real-Time IST Position */}
            <section className="hg-glass-flat rounded-2xl p-4 flex flex-col justify-between space-y-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
                  <h3 className="text-sm font-semibold text-[#f5f3ef]">1. Scheduled IST Simulation</h3>
                  <span className={`font-mono text-[11px] font-medium ${liveData.tracking_mode === 'LIVE_API_TRACKING' ? 'text-emerald-400' : 'text-[#e3c28d]'}`}>
                    {liveData.tracking_mode === 'LIVE_API_TRACKING' ? 'LIVE API OFFSET' : 'SIMULATED (NO LIVE API)'}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#f5f3ef]/50">Current Phase</span>
                    <span className="font-medium text-[#f5f3ef]">{formatPhaseLabel(liveData.position.phase)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#f5f3ef]/50">Route Progress</span>
                    <span className="font-mono tabular-nums font-semibold text-[#f5f3ef]">
                      {liveData.position.progress_percent}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-200"
                      style={{ width: `${liveData.position.progress_percent}%` }}
                    />
                  </div>
                  <div className="flex justify-between gap-2 pt-1">
                    <span className="text-[#f5f3ef]/50">Last → Next Halt</span>
                    <span className="font-mono text-[#f5f3ef]/88 text-right">
                      {liveData.position.last_stop?.code || '--'} → {liveData.position.next_stop?.code || '--'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#f5f3ef]/50">Next Scheduled Halt</span>
                    <span className="font-mono tabular-nums text-[#f5f3ef]/88 text-right">
                      {liveData.position.next_stop
                        ? `${liveData.position.next_stop.name} (${liveData.position.eta_next_stop_mins !== null ? `in ${formatMinutes(liveData.position.eta_next_stop_mins)}` : '--'})`
                        : '--'}
                    </span>
                  </div>
                  {liveData.position.nearest_passing_node && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[#f5f3ef]/50">Near Passing Node</span>
                      <span className="font-mono text-[#f5f3ef]/78 text-right">
                        {liveData.position.nearest_passing_node.code} · {liveData.position.nearest_passing_node.name}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <p className="text-[11px] text-[#f5f3ef]/50 pt-2 border-t border-white/[0.07]">
                Computed from verified IST timetable &amp; {liveData.rail_path.vertex_count}-vertex corridor geometry. Auto-refreshes every 20s.
              </p>
            </section>

            {/* Mode 2: On-Board Passenger GPS Tracker */}
            <section className="hg-glass-flat rounded-2xl p-4 flex flex-col justify-between space-y-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
                  <h3 className="text-sm font-semibold text-[#f5f3ef]">2. On-Board Passenger GPS</h3>
                  <span className={`font-mono text-[11px] font-medium ${gpsActive ? 'text-[#e3c28d]' : 'text-[#f5f3ef]/50'}`}>
                    {gpsActive ? 'GPS STREAMING' : 'STANDBY'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {!gpsActive ? (
                    <button
                      type="button"
                      onClick={startGpsWatch}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium hg-paper-cta rounded-full transition-colors whitespace-nowrap"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Start Live GPS Tracking
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopGpsWatch}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-700 text-white rounded-md hover:bg-red-800 transition-colors whitespace-nowrap"
                    >
                      <Square className="w-3 h-3" />
                      Stop GPS
                    </button>
                  )}
                  {gpsStatusText && (
                    <span className="text-[11px] font-mono text-[#f5f3ef]/50 truncate">{gpsStatusText}</span>
                  )}
                </div>

                {gpsError && (
                  <p className="text-xs text-[#f08a6b] bg-[#f08a6b]/12 border border-[#f08a6b]/35 rounded px-2.5 py-1.5">
                    {gpsError}
                  </p>
                )}

                {gpsData ? (
                  <div className="space-y-1.5 text-xs">
                    {gpsData.off_corridor_notice && (
                      <p className="text-[11px] text-[#e3c28d] bg-[#e3c28d]/10 border border-[#e3c28d]/30 rounded px-2.5 py-1.5">
                        {gpsData.off_corridor_notice}
                      </p>
                    )}
                    <div className="flex justify-between gap-2">
                      <span className="text-[#f5f3ef]/50">Live GPS Speed</span>
                      <span className="font-mono tabular-nums font-semibold text-[#f5f3ef]">
                        {gpsData.gps_speed_kmh !== null ? `${gpsData.gps_speed_kmh} km/h` : 'Unavailable'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#f5f3ef]/50">Track Offset</span>
                      <span className="font-mono tabular-nums text-[#f5f3ef]/88">
                        {gpsData.off_track_km} km ({gpsData.on_corridor ? 'On Corridor' : 'Off Corridor'})
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#f5f3ef]/50">Nearest Station</span>
                      <span className="font-mono text-[#f5f3ef]/88 text-right">
                        {gpsData.nearest_corridor_station
                          ? `${gpsData.nearest_corridor_station.code} (${gpsData.nearest_corridor_station.distance_km} km · ${gpsData.nearest_corridor_station.status})`
                          : '--'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#f5f3ef]/50">To Next Halt</span>
                      <span className="font-mono tabular-nums text-[#f5f3ef]/88">
                        {gpsData.next_scheduled_halt
                          ? `${gpsData.next_scheduled_halt.code} · ${gpsData.distance_to_next_halt_km ?? '--'} km`
                          : '--'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#f5f3ef]/50">Schedule Variance</span>
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          gpsData.schedule_variance_mins === null
                            ? 'text-[#f5f3ef]/50'
                            : gpsData.schedule_variance_mins > 5
                              ? 'text-[#e3c28d]'
                              : gpsData.schedule_variance_mins < -5
                                ? 'text-emerald-400'
                                : 'text-[#f5f3ef]'
                        }`}
                      >
                        {gpsData.schedule_variance_mins === null
                          ? 'Outside window'
                          : gpsData.schedule_variance_mins > 0
                            ? `+${gpsData.schedule_variance_mins} min late`
                            : gpsData.schedule_variance_mins < 0
                              ? `${gpsData.schedule_variance_mins} min early`
                              : 'On Schedule'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#f5f3ef]/50 leading-relaxed">
                    When aboard the train, browser Geolocation snaps your real-time GPS coordinates to this verified rail polyline to compute speed, nearest passing station, distance to next halt, and actual schedule variance.
                  </p>
                )}
              </div>

              <p className="text-[11px] text-[#f5f3ef]/50 pt-2 border-t border-white/[0.07]">
                100% free browser Geolocation API · Coordinates never stored.
              </p>
            </section>

            {/* Mode 3: Bring-Your-Own Live Delay API Adapter */}
            <section className="hg-glass-flat rounded-2xl p-4 flex flex-col justify-between space-y-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
                  <h3 className="text-sm font-semibold text-[#f5f3ef]">3. Live Delay API Adapter</h3>
                  <span
                    className={`font-mono text-[11px] font-medium ${
                      liveData.live_api.provider_live
                        ? 'text-emerald-400'
                        : liveData.live_api.provider_configured
                          ? 'text-[#e3c28d]'
                          : 'text-[#f5f3ef]/50'
                    }`}
                  >
                    {liveData.live_api.provider_live
                      ? 'CONNECTED'
                      : liveData.live_api.provider_configured
                        ? 'FALLBACK'
                        : 'UNCONFIGURED'}
                  </span>
                </div>

                {liveData.live_api.provider_live ? (
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#f5f3ef]/50">Live Reported Delay</span>
                      <span className="font-mono tabular-nums font-semibold text-[#f5f3ef]">
                        {liveData.live_api.delay_mins > 0
                          ? `+${liveData.live_api.delay_mins} min late`
                          : liveData.live_api.delay_mins < 0
                            ? `${liveData.live_api.delay_mins} min early`
                            : 'Right Time'}
                      </span>
                    </div>
                    {liveData.live_api.current_station_name && (
                      <div className="flex justify-between gap-2">
                        <span className="text-[#f5f3ef]/50">Reported Station</span>
                        <span className="font-mono text-[#f5f3ef]/88 text-right">
                          {liveData.live_api.current_station_code ? `${liveData.live_api.current_station_code} · ` : ''}
                          {liveData.live_api.current_station_name}
                        </span>
                      </div>
                    )}
                    {liveData.live_api.status_message && (
                      <p className="text-xs text-[#f5f3ef]/78 bg-white/[0.03] border border-white/[0.10] rounded px-2.5 py-1.5">
                        {liveData.live_api.status_message}
                      </p>
                    )}
                    {liveData.live_api.provider_host && (
                      <div className="text-[11px] font-mono text-[#f5f3ef]/50">
                        Source: {liveData.live_api.provider_host}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 text-xs text-[#f5f3ef]/62 leading-relaxed">
                    {liveData.live_api.error && (
                      <p className="text-[#e3c28d] bg-[#e3c28d]/10 border border-[#e3c28d]/30 rounded px-2.5 py-1.5">
                        {liveData.live_api.error}
                      </p>
                    )}
                    <p>
                      Official CRIS/NTES does not offer a public free bulk running-status API. Configure optional server-side
                      environment secrets (<code className="font-mono text-[11px] text-[#f5f3ef]/88">LIVE_RAIL_API_URL</code> &amp;{' '}
                      <code className="font-mono text-[11px] text-[#f5f3ef]/88">LIVE_RAIL_API_KEY</code>) to automatically shift
                      the corridor map by real upstream delay minutes.
                    </p>
                    <p>
                      Until configured, this dashboard cleanly defaults to Mode 1 Scheduled IST Position and links directly to
                      official NTES for live delay confirmation.
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-white/[0.07] flex items-center justify-between text-[11px]">
                <span className="text-[#f5f3ef]/50">Server-side proxy only</span>
                <a
                  href={liveData.ntes_verify_url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[#e3c28d] hover:underline inline-flex items-center gap-1"
                >
                  Open NTES <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </section>
          </div>
        </>
      )}

      {/* Interactive Live Corridor Leaflet Map (always mounted so Leaflet initializes cleanly on first paint) */}
      <section className="hg-glass-flat rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.10] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {liveData ? (
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="font-semibold text-[#f5f3ef]">
                  Live Corridor Map · {liveData.train.train_number}
                </span>
                <span className="text-white/20">·</span>
                <span className="text-[#f5f3ef]/62">
                  {liveData.rail_path.vertex_count} vertices · {liveData.rail_path.stops.length} halts
                </span>
                <span className="text-white/20">·</span>
                <span className="text-[#f5f3ef]/50">Geometry: {liveData.rail_path.geometry_source}</span>
              </div>
            ) : (
              <div className="text-xs font-mono text-[#f5f3ef]/50">
                Live Corridor Map · Loading verified rail corridor...
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!liveData}
              onClick={centerOnActiveTrain}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md text-[#f5f3ef]/78 hover:bg-white/[0.03] transition-colors whitespace-nowrap disabled:opacity-40"
            >
              <Crosshair className="w-3.5 h-3.5" />
              Center on Train
            </button>
            <button
              type="button"
              onClick={() => setShowIndiaBorders((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                showIndiaBorders
                  ? 'bg-[#e3c28d]/[0.12] border-[#e3c28d]/45 text-[#e3c28d]'
                  : 'bg-[#131419] border-white/[0.12] text-[#f5f3ef]/78 hover:bg-white/[0.03]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              States (36)
            </button>
            <button
              type="button"
              onClick={() => setShowDistrictBorders((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                showDistrictBorders
                  ? 'bg-[#e3c28d]/[0.12] border-[#e3c28d]/45 text-[#e3c28d]'
                  : 'bg-[#131419] border-white/[0.12] text-[#f5f3ef]/78 hover:bg-white/[0.03]'
              }`}
            >
              <Grid2x2 className="w-3.5 h-3.5" />
              Districts (737)
            </button>
            <button
              type="button"
              onClick={() => setShowRailTiles((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                showRailTiles
                  ? 'bg-[#e3c28d]/[0.12] border-[#e3c28d]/45 text-[#e3c28d]'
                  : 'bg-[#131419] border-white/[0.12] text-[#f5f3ef]/78 hover:bg-white/[0.03]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              India Rail Network
            </button>
            <button
              type="button"
              disabled={!liveData || liveData.rail_path.passing_stations.length === 0}
              onClick={() => setShowPassingNodes((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap disabled:opacity-40 ${
                showPassingNodes
                  ? 'bg-[#e3c28d] border-[#e3c28d] text-[#17161a]'
                  : 'bg-[#131419] border-white/[0.12] text-[#f5f3ef]/78 hover:bg-white/[0.03]'
              }`}
            >
              {showPassingNodes ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              Passing-Through ({liveData?.rail_path.passing_stations.length ?? 0})
            </button>
            <button
              type="button"
              disabled={!liveData}
              onClick={() => {
                if (mapInstanceRef.current && boundsRef.current) {
                  mapInstanceRef.current.invalidateSize({ animate: false });
                  mapInstanceRef.current.fitBounds(boundsRef.current, { padding: [44, 44], maxZoom: 12 });
                }
              }}
              aria-label="Fit corridor to view"
              className="p-1.5 bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md text-[#f5f3ef]/62 hover:bg-white/[0.03] disabled:opacity-40"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="relative h-[440px] w-full bg-white/[0.06]">
          <div ref={mapContainerRef} className="h-full w-full z-0" />
          {loading && (
            <div className="absolute inset-0 z-10 bg-[#08080a]/75 backdrop-blur-sm flex items-center justify-center text-xs font-medium text-[#f5f3ef]/78">
              Tracing verified rail corridor &amp; live IST position...
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-white/[0.10] bg-white/[0.035] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#f5f3ef]/62">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-emerald-400 inline-block" /> Completed Corridor
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#e3c28d] inline-block" /> Remaining Corridor
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#f08a6b] inline-block" /> Active Halt / GPS Snap
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" /> Passenger GPS Fix
            </span>
          </div>
          <span className="font-mono text-[#f5f3ef]/50">Click station marker for schedule · Double-click to open Station Master</span>
        </div>
      </section>

      {liveData && (
        <>
          {/* Chronological Station Progress Timeline */}
          <section className="hg-glass-flat rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.10] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-lg font-normal tracking-tight text-[#f5f3ef]">
                  Scheduled Station Progress Timeline ({liveData.position.stop_states.length} Halts)
                </h3>
                <p className="text-xs text-[#f5f3ef]/50">
                  Evaluated against IST {liveData.position.ist.time_ist} (Departure Day Offset: +{liveData.start_day_offset}d).
                  Click any station to open Station Master.
                </p>
              </div>
              <span className="font-mono text-xs text-[#f5f3ef]/50 tabular-nums">
                {liveData.position.stop_states.filter((s) => s.state === 'PASSED').length} / {liveData.position.stop_states.length} passed
              </span>
            </div>

            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/50">
                  <tr>
                    <th className="py-2 px-3.5">#</th>
                    <th className="py-2 px-3.5">Station</th>
                    <th className="py-2 px-3.5">Arr (IST)</th>
                    <th className="py-2 px-3.5">Dep (IST)</th>
                    <th className="py-2 px-3.5 text-right">Halt</th>
                    <th className="py-2 px-3.5 text-right">Day</th>
                    <th className="py-2 px-3.5">Live State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {liveData.position.stop_states.map((st, idx) => (
                    <tr
                      key={`${idx}-${st.code}`}
                      className={
                        st.state === 'CURRENT' || st.state === 'NEXT'
                          ? 'bg-[#e3c28d]/[0.09] hover:bg-[#e3c28d]/[0.12]'
                          : st.state === 'PASSED'
                            ? 'bg-white/[0.02] text-[#f5f3ef]/50 hover:bg-white/[0.03]'
                            : 'hover:bg-white/[0.03]'
                      }
                    >
                      <td className="py-2 px-3.5 font-mono tabular-nums text-[#f5f3ef]/38">{idx + 1}</td>
                      <td className="py-2 px-3.5">
                        <button
                          type="button"
                          onClick={() => onInspectStation(st.code)}
                          className="inline-flex items-center gap-1.5 text-left hover:text-[#e3c28d]"
                        >
                          <span className="font-mono font-semibold text-[#e3c28d]">{st.code}</span>
                          <span className="font-medium text-[#f5f3ef]">{st.name}</span>
                        </button>
                      </td>
                      <td className="py-2 px-3.5 font-mono tabular-nums text-[#f5f3ef]/88">{st.arr || '--'}</td>
                      <td className="py-2 px-3.5 font-mono tabular-nums text-[#f5f3ef]/88">{st.dep || '--'}</td>
                      <td className="py-2 px-3.5 text-right font-mono tabular-nums text-[#f5f3ef]/62">
                        {st.halt !== null ? `${st.halt}m` : '--'}
                      </td>
                      <td className="py-2 px-3.5 text-right font-mono tabular-nums text-[#f5f3ef]/62">
                        +{st.day}
                      </td>
                      <td className="py-2 px-3.5 font-mono text-[11px] whitespace-nowrap">
                        <span
                          className={
                            st.state === 'CURRENT'
                              ? 'text-[#e3c28d] font-semibold'
                              : st.state === 'NEXT'
                                ? 'text-[#e3c28d] font-semibold'
                                : st.state === 'PASSED'
                                  ? 'text-emerald-400'
                                  : 'text-[#f5f3ef]/50'
                          }
                        >
                          {st.state === 'CURRENT'
                            ? 'AT HALT'
                            : st.state === 'NEXT'
                              ? 'NEXT HALT'
                              : st.state === 'PASSED'
                                ? 'PASSED'
                                : 'UPCOMING'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
