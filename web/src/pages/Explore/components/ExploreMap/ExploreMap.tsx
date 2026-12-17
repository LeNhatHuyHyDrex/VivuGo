import React, { useEffect, useMemo } from "react";
import { MapContainer, Marker, Polyline, useMap, Circle, TileLayer } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useNavigate } from "react-router-dom";
import styles from "./ExploreMap.module.scss";
import {
  Plus,
  Minus,
  Crosshair,
  Sparkle,
  MapPinPlus,
  ForkKnife,
  Bed,
  Star,
  X,
  MapPin,
} from "@phosphor-icons/react";
import { renderToString } from "react-dom/server";
import { motion, AnimatePresence } from "framer-motion";
import CategoryTabs from "../CategoryTabs/CategoryTabs";
import type { ExploreCatalogItem } from "../../../../services/exploreCatalogService";

interface Props {
  places: ExploreCatalogItem[];
  selectedPoints: ExploreCatalogItem[];
  onToggleSelection: (item: ExploreCatalogItem) => void;
  activePointId?: string | null;
  onPointClick?: (id: string) => void;
  routeGeometry?: [number, number][] | null;
  activeCategory: string;
  nearbyServices?: ExploreCatalogItem[];
  primaryActivePointId?: string | null;
  onClosePanel?: () => void;
  onCategoryChange?: (category: string) => void;
}

const hasCoordinates = (item: ExploreCatalogItem) =>
  Number.isFinite(item.latitude) && Number.isFinite(item.longitude);

const MapController: React.FC<{
  places: ExploreCatalogItem[];
  nearbyServices: ExploreCatalogItem[];
  activePointId?: string | null;
  routeGeometry?: [number, number][] | null;
}> = ({ places, nearbyServices, activePointId, routeGeometry }) => {
  const map = useMap();

  useEffect(() => {
    if (activePointId) {
      const point = [...places, ...nearbyServices].find(
        (item) => item.id === activePointId && hasCoordinates(item),
      );
      if (point) {
        map.flyTo([point.latitude!, point.longitude!], 14, {
          duration: 1.5,
          easeLinearity: 0.25,
        });
        return;
      }
    }

    const validRoute = routeGeometry?.filter(
      (point) => Number.isFinite(point?.[0]) && Number.isFinite(point?.[1]),
    );
    if (validRoute && validRoute.length > 0) {
      map.fitBounds(L.latLngBounds(validRoute).pad(0.1));
      return;
    }

    const validPlaces = places.filter(hasCoordinates);
    if (validPlaces.length > 0) {
      map.fitBounds(
        L.latLngBounds(validPlaces.map((item) => [item.latitude!, item.longitude!])),
        { padding: [32, 32] },
      );
    }
  }, [places, nearbyServices, map, routeGeometry, activePointId]);

  return null;
};

const ExploreMarker: React.FC<{
  item: ExploreCatalogItem;
  isSelected: boolean;
  isActive: boolean;
  onClick?: () => void;
}> = ({ item, isSelected, isActive, onClick }) => {
  const iconClass = item.type === "food" ? styles.food : item.type === "bed" ? styles.bed : styles.pin;
  const icon = L.divIcon({
    className: `${styles.markerWrap} ${isActive ? styles.activeZIndex : ""}`,
    html: renderToString(
      <div className={`${styles.markerContent} ${isSelected ? styles.selected : ""} ${isActive ? styles.active : ""} ${iconClass}`}>
        <div className={`${styles.markerCircle} ${iconClass}`}>
          {item.type === "food" ? <ForkKnife weight="fill" size={20} /> : item.type === "bed" ? <Bed weight="fill" size={20} /> : <Sparkle weight="fill" size={20} />}
        </div>
        <div className={styles.markerLabel}>{item.name.substring(0, 12)}{item.name.length > 12 ? "..." : ""}</div>
      </div>,
    ),
    iconSize: [100, 40],
    iconAnchor: [20, 40],
    popupAnchor: [30, -40],
  });

  return (
    <Marker
      position={[item.latitude!, item.longitude!]}
      icon={icon}
      eventHandlers={{ click: onClick }}
      zIndexOffset={isActive ? 1000 : 0}
    />
  );
};

const MapControls: React.FC = () => {
  const map = useMap();
  return (
    <div className={styles.controls}>
      <button type="button" onClick={() => map.zoomIn()} title="Phóng to" aria-label="Phóng to"><Plus size={20} weight="bold" /></button>
      <button type="button" onClick={() => map.zoomOut()} title="Thu nhỏ" aria-label="Thu nhỏ"><Minus size={20} weight="bold" /></button>
      <button type="button" onClick={() => map.locate().on("locationfound", (event) => map.flyTo(event.latlng, 15))} title="Vị trí của tôi" aria-label="Vị trí của tôi"><Crosshair size={20} weight="bold" /></button>
    </div>
  );
};

const ExploreMap: React.FC<Props> = ({
  places,
  selectedPoints,
  onToggleSelection,
  activePointId,
  onPointClick,
  routeGeometry,
  activeCategory,
  nearbyServices = [],
  primaryActivePointId,
  onClosePanel,
  onCategoryChange,
}) => {
  const navigate = useNavigate();
  const activeItem = [...places, ...nearbyServices].find((item) => item.id === activePointId);
  const primaryItem = places.find((item) => item.id === primaryActivePointId);
  const activePos: [number, number] | null = primaryItem && hasCoordinates(primaryItem)
    ? [primaryItem.latitude!, primaryItem.longitude!]
    : null;
  const mappableItems = useMemo(
    () => [...places, ...nearbyServices].filter(hasCoordinates),
    [places, nearbyServices],
  );
  const mapProvider = (import.meta.env.VITE_MAP_PROVIDER || "OPENSTREETMAP").trim().toUpperCase();
  const mapProviderConfigured = mapProvider === "OPENSTREETMAP";

  return (
    <div className={styles.mapContainer}>
      {onCategoryChange && <CategoryTabs activeCategory={activeCategory} onCategoryChange={onCategoryChange} className={styles.mapCategoryTabs} />}
      {mappableItems.length === 0 || !mapProviderConfigured ? (
        <div className={styles.mapLimitation} role="status">
          <MapPin size={30} aria-hidden="true" />
          <strong>{mappableItems.length === 0 ? "Chưa có vị trí bản đồ khả dụng" : "Bản đồ chưa được cấu hình"}</strong>
          <span>
            {mappableItems.length === 0
              ? "Các địa điểm vẫn có thể xem trong danh sách, nhưng chưa thể hiển thị marker khi thiếu tọa độ thực."
              : "Danh sách và thông tin địa điểm vẫn khả dụng. Bản đồ nền chỉ hiển thị khi ứng dụng được cấu hình provider hợp lệ."}
          </span>
        </div>
      ) : (
        <MapContainer center={[mappableItems[0].latitude!, mappableItems[0].longitude!]} zoom={12} zoomControl={false} style={{ height: "100%", width: "100%" }}>
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            // Some Vietnamese ISP resolvers cannot find openstreetmap.org: retry once on the German mirror.
            eventHandlers={{
              tileerror: ({ tile, coords }) => {
                if (tile.dataset.fallback) return;
                tile.dataset.fallback = "1";
                tile.src = `https://tile.openstreetmap.de/${coords.z}/${coords.x}/${coords.y}.png`;
              },
            }}
          />
          <MapController places={places} nearbyServices={nearbyServices} activePointId={activePointId} routeGeometry={routeGeometry} />
          <MapControls />
          {routeGeometry && <Polyline positions={routeGeometry} pathOptions={{ color: "#33d7d1", weight: 5, opacity: 0.8, dashArray: "1, 10", lineCap: "round" }} />}
          {activePos && <Circle center={activePos} radius={1000} pathOptions={{ fillColor: "#33d7d1", fillOpacity: 0.15, color: "#33d7d1", weight: 2, dashArray: "5, 10" }} />}
          {mappableItems.map((item) => (
            <ExploreMarker
              key={item.id}
              item={item}
              isSelected={selectedPoints.some((point) => point.id === item.id)}
              isActive={item.id === activePointId}
              onClick={() => onPointClick?.(item.id)}
            />
          ))}
        </MapContainer>
      )}

      {routeGeometry && <div className={styles.routeBadge}><Sparkle size={18} weight="fill" /><span>Lộ trình tối ưu bởi AI</span></div>}

      <div className={styles.mapLegend}>
        <div className={styles.legendTitle}>Ghi chú</div>
        {(activeCategory === "all" || activeCategory === "food") && <div className={styles.legendItem}><div className={`${styles.legendDot} ${styles.foodDot}`} /><span>Ẩm thực</span></div>}
        {(activeCategory === "all" || activeCategory === "bed") && <div className={styles.legendItem}><div className={`${styles.legendDot} ${styles.bedDot}`} /><span>Khách sạn</span></div>}
        {(activeCategory === "all" || activeCategory === "pin") && <div className={styles.legendItem}><div className={`${styles.legendDot} ${styles.pinDot}`} /><span>Tham quan</span></div>}
      </div>

      <AnimatePresence>
        {activeItem && (
          <motion.div className={styles.infoPanel} initial={{ x: -400, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -400, opacity: 0 }} transition={{ type: "spring", damping: 25, stiffness: 200 }}>
            <button type="button" className={styles.closePanel} onClick={onClosePanel} aria-label="Đóng thông tin địa điểm"><X size={20} weight="bold" /></button>
            <div className={styles.panelContent}>
              <div className={styles.panelImage}>
                {activeItem.imageUrl ? <img src={activeItem.imageUrl} alt={activeItem.name} /> : <div className={styles.panelImageMissing}><MapPin size={32} aria-hidden="true" /><span>Chưa có ảnh</span></div>}
                <div className={styles.imageOverlay}><span className={styles.panelType}>{activeItem.type === "food" ? "Ẩm thực" : activeItem.type === "bed" ? "Lưu trú" : "Tham quan"}</span></div>
              </div>
              <div className={styles.panelBody}>
                <div className={styles.panelHeader}>
                  <h3 className={styles.panelTitle}>{activeItem.name}</h3>
                  {activeItem.rating !== null && <div className={styles.panelRating}><Star weight="fill" size={16} color="#f59e0b" /><span>{activeItem.rating.toLocaleString("vi-VN")}</span></div>}
                </div>
                <div className={styles.panelAddress}><MapPin size={18} weight="fill" /><p>{activeItem.location}</p></div>
                {activeItem.description && <p className={styles.panelDesc}>{activeItem.description}</p>}
                <div className={styles.panelActions}>
                  <button type="button" className={`${styles.panelAddBtn} ${selectedPoints.some((point) => point.id === activeItem.id) ? styles.remove : ""}`} onClick={() => onToggleSelection(activeItem)}>
                    {selectedPoints.some((point) => point.id === activeItem.id) ? <><Minus weight="bold" size={18} /> Xóa khỏi lộ trình</> : <><MapPinPlus size={18} weight="bold" /> Thêm vào lộ trình</>}
                  </button>
                  <button type="button" className={styles.panelDetailBtn} onClick={() => navigate(`/catalog/${encodeURIComponent(activeItem.slug)}`)}>Xem chi tiết</button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ExploreMap;
