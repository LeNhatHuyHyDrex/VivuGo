import React, { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import styles from "./JourneyMap.module.scss";
import { CornersOut, MapTrifold, Calendar, ArrowRight } from "@phosphor-icons/react";
import { useNavigate } from "react-router-dom";
import type { TripPlan } from "../../types";
import { dateOfDay, hasRealCoords } from "../../../ItineraryDetail/itineraryModel";

// Pins are drawn inline (no remote image), so they can never show as broken icons.
const pinIcon = (color: string, glyph: string) =>
  L.divIcon({
    className: "journey-pin",
    html: `<div style="width:30px;height:30px;border-radius:50% 50% 50% 4px;background:${color};transform:rotate(-45deg);display:grid;place-items:center;border:2px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,.3)"><span style="transform:rotate(45deg);color:#fff;font-weight:800;font-size:13px;line-height:1">${glyph}</span></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28],
  });

// Xanh ngọc đồng bộ theme Cyan cho điểm tham quan, tím cho chỗ ở
const cyanIcon = pinIcon("#14b8b0", "●");
const violetIcon = pinIcon("#8b5cf6", "⌂");

const CITY_COORDS: Record<string, [number, number]> = {
  "đà nẵng": [16.0544, 108.2022],
  "da nang": [16.0544, 108.2022],
  "hà nội": [21.0285, 105.8542],
  "ha noi": [21.0285, 105.8542],
  "hồ chí minh": [10.8231, 106.6297],
  "ho chi minh": [10.8231, 106.6297],
  "sài gòn": [10.8231, 106.6297],
  "hội an": [15.8801, 108.338],
  "hoi an": [15.8801, 108.338],
  "huế": [16.4637, 107.5909],
  "hue": [16.4637, 107.5909],
  "nha trang": [12.2388, 109.1967],
  "đà lạt": [11.9404, 108.4583],
  "da lat": [11.9404, 108.4583],
  "phú quốc": [10.2899, 103.984],
  "phu quoc": [10.2899, 103.984],
  "quy nhơn": [13.783, 109.2197],
  "quy nhon": [13.783, 109.2197],
  "vũng tàu": [10.346, 107.0843],
  "vung tau": [10.346, 107.0843],
  "sa pa": [22.3364, 103.8438],
  "sapa": [22.3364, 103.8438],
  "hạ long": [20.9505, 107.0734],
  "ha long": [20.9505, 107.0734],
  "ninh bình": [20.2506, 105.9745],
  "ninh binh": [20.2506, 105.9745],
};

const DEFAULT_CENTER: [number, number] = [16.0544, 108.2022];

function getCityCoords(cityName?: string): [number, number] {
  if (!cityName) return DEFAULT_CENTER;
  const normalized = cityName.toLowerCase().trim();
  for (const [key, coords] of Object.entries(CITY_COORDS)) {
    if (normalized.includes(key)) return coords;
  }
  return DEFAULT_CENTER;
}

interface MapPoint {
  id: string;
  name: string;
  pos: [number, number];
  date: string;
  isLodging: boolean;
}

const MapRecenter: React.FC<{ center: [number, number] }> = ({ center }) => {
  const map = useMap();
  useEffect(() => {
    map.setView(center);
  }, [center, map]);
  return null;
};

interface JourneyMapProps {
  trip?: TripPlan | null;
}

const JourneyMap: React.FC<JourneyMapProps> = ({ trip }) => {
  const navigate = useNavigate();

  // Real coordinates only: the saved stay + every stop that has a genuine location.
  const { markers, route } = useMemo(() => {
    const list: MapPoint[] = [];
    const path: [number, number][] = [];
    if (trip) {
      const { lodging, points, meta } = trip.state;
      if (hasRealCoords(lodging)) {
        list.push({
          id: "lodging",
          name: lodging!.name,
          pos: [lodging!.lat as number, lodging!.lng as number],
          date: `${lodging!.nights} đêm`,
          isLodging: true,
        });
      }
      for (const p of points) {
        if (!hasRealCoords(p)) continue;
        list.push({
          id: p.id,
          name: p.name,
          pos: [p.lat, p.lng],
          date: dateOfDay(meta.startDate, p.day || 1),
          isLodging: false,
        });
        path.push([p.lat, p.lng]);
      }
    }
    return { markers: list, route: path };
  }, [trip]);

  const destinationName = trip?.destination || trip?.title || "";
  const centerPos: [number, number] = markers.length > 0 ? markers[0].pos : getCityCoords(destinationName);

  const handleGoToDetail = () => {
    navigate(trip?.id ? `/itinerary-detail/${trip.id}` : "/planner");
  };

  return (
    <div className={styles.journeyMap}>
      <div className={styles.sectionHeader}>
        <div className={styles.headerTitle}>
          <div className={styles.iconBox}>
            <MapTrifold size={20} weight="bold" />
          </div>
          <div className={styles.headerInfo}>
            <h3>{trip ? trip.title || "Hành trình sắp tới" : "Hành trình sắp tới"}</h3>
            <p>{trip ? `${trip.dateRange} · ${trip.days} ngày` : "Chưa có chuyến đi — hãy lên kế hoạch với VivuGo AI"}</p>
          </div>
        </div>
        <button className={styles.btnMaximize} onClick={handleGoToDetail}>
          <CornersOut size={20} weight="bold" />
          <span>{trip ? "Chi tiết" : "Lên kế hoạch"}</span>
        </button>
      </div>

      <div className={styles.mapWrapper}>
        <MapContainer center={centerPos} zoom={markers.length > 0 ? 12 : 11} className={styles.leafletContainer} zoomControl={false}>
          <MapRecenter center={centerPos} />
          <TileLayer
            attribution="© Google Maps"
            url="https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}"
            subdomains={["mt0", "mt1", "mt2", "mt3"]}
            maxZoom={20}
          />

          {route.length > 1 && (
            <Polyline
              positions={route}
              pathOptions={{ color: "#33d7d1", weight: 4, opacity: 0.6, dashArray: "10, 10", lineJoin: "round" }}
            />
          )}

          {markers.map((point) => (
            <Marker key={point.id} position={point.pos} icon={point.isLodging ? violetIcon : cyanIcon}>
              <Popup>
                <div className={styles.mapPopup}>
                  <h5>{point.name}</h5>
                  {point.date && (
                    <div className={styles.popupMeta}>
                      <Calendar size={14} weight="fill" />
                      <span>{point.isLodging ? `Chỗ ở · ${point.date}` : point.date}</span>
                    </div>
                  )}
                  <button className={styles.popupLink} onClick={handleGoToDetail}>
                    Xem lịch trình <ArrowRight size={12} weight="bold" />
                  </button>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
    </div>
  );
};

export default JourneyMap;
