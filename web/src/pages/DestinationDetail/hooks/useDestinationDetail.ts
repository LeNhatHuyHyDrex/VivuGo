import { useRef, useState, useEffect } from "react";
import { useLocation, useParams } from "react-router-dom";
import AOS from "aos";
import {
  getAttractionDetail,
  getCatalogItemDetail,
  mapCatalogItemToDestination,
  type Destination,
  getAllNearbyServices,
  type NearbyService,
} from "../../../services/destinationService";
import { getHotelDetail } from "../../../services/hotelService";
import { getRestaurantDetail } from "../../../services/restaurantService";

type DetailType = "hotel" | "restaurant" | "attraction";

export const useDestinationDetail = () => {
  const { id, slug } = useParams<{ id: string; slug: string }>();
  const location = useLocation();
  const [data, setData] = useState<Destination | null>(null);
  const [nearbyServices, setNearbyServices] = useState<NearbyService[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<string>("overview");
  const requestIdRef = useRef(0);

  useEffect(() => {
    const requestId = ++requestIdRef.current;
    const isCatalogRoute = Boolean(slug);
    const identifier = slug ?? id;

    const fetchAllData = async () => {
      if (!identifier) {
        if (requestIdRef.current !== requestId) return;
        setIsLoading(false);
        return;
      }

      const isHotel = location.pathname.includes("/hotel/");
      const isRestaurant = location.pathname.includes("/restaurant/");
      const targetType: DetailType = isHotel
        ? "hotel"
        : isRestaurant
          ? "restaurant"
          : "attraction";

      try {
        if (requestIdRef.current !== requestId) return;
        setIsLoading(true);
        setData(null);
        setNearbyServices([]);
        setActiveTab("overview");

        if (isCatalogRoute) {
          const detailRes = await getCatalogItemDetail(identifier);
          if (requestIdRef.current !== requestId) return;
          const item = detailRes.data.data;
          if (!item) throw new Error("Catalog detail response is empty");
          const mainData = mapCatalogItemToDestination(item);
          setData(mainData);
          document.title = `${mainData.name} - VivuGo`;
          return;
        }

        let detailRes;
        if (isHotel) detailRes = await getHotelDetail(identifier);
        else if (isRestaurant) detailRes = await getRestaurantDetail(identifier);
        else detailRes = await getAttractionDetail(identifier);

        if (requestIdRef.current !== requestId) return;
        if (detailRes.data?.status !== 200 || !detailRes.data.data) {
          throw new Error("Destination detail response is empty");
        }

        const mainData = detailRes.data.data;
        setData(mainData);
        document.title = `${mainData.name} - VivuGo`;

        try {
          const nearbyRes = await getAllNearbyServices(identifier, targetType);
          if (requestIdRef.current !== requestId) return;
          if (nearbyRes.status === 200 && nearbyRes.data && nearbyRes.data.length > 0) {
            const rawServices = nearbyRes.data.filter((service) => service.status === "ACTIVE");
            setNearbyServices(rawServices.filter((service, index, all) =>
              all.findIndex((candidate) => candidate.id === service.id) === index,
            ));
          }
        } catch {
          if (requestIdRef.current === requestId) setNearbyServices([]);
        }
      } catch {
        if (requestIdRef.current === requestId) {
          setData(null);
          setNearbyServices([]);
        }
      } finally {
        if (requestIdRef.current === requestId) setIsLoading(false);
      }
    };

    void fetchAllData();
    AOS.init({ duration: 800, once: true });
    window.scrollTo(0, 0);
  }, [id, slug, location.pathname]);

  return {
    data,
    nearbyServices,
    isLoading,
    activeTab,
    setActiveTab,
    normalizedServices: nearbyServices,
    isCatalogRoute: Boolean(slug),
  };
};
