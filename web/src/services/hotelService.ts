import type { AxiosResponse } from "axios";
import instance from "../utils/AxiosCustomize";
import type { BackendResponse } from "../types/backend";
import { type Destination } from "./destinationService";
import { type HighlightItem } from "./highlightService";

// Helper function to format price
function formatPrice(price: number, currency: string): string {
  if (!price || price === 0) return "Giá liên hệ";

  const formatted = new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: currency === 'VND' ? 'VND' : 'USD',
    currencyDisplay: 'narrowSymbol'
  }).format(price);

  return formatted;
}

export interface HotelService {
  id: number;
  type: "Khách sạn" | "Nhà hàng" | "Tour";
  name: string;
  location: string;
  price: string;
  unit: string;
  rating: number;
  image: string;
  buttonText: string;
}

export interface ReviewItemData {
  user: string;
  avatar: string;
  rating: number;
  date: string;
  tag: string;
  content: string;
  images?: string[];
}

export interface ReviewsData {
  average: number;
  total: number;
  breakdown: { stars: number; percentage: number }[];
  list: ReviewItemData[];
}

export interface WeatherData {
  temp: number;
  description: string;
  icon: string;
}

export interface BackendHotel {
  id: number | string;
  name: string;
  description: string | null;
  location: string | { lat?: number; lng?: number; city?: string; addressLine?: string } | null;
  addressDetailed?: string | null;
  rating: number;
  reviewCount: number | null;
  imageUrl: string | null;
  media?: Array<{ url?: string }> | null;
  gallery?: string[] | null;
  slug?: string;
  type?: string;
  accommodationType?: string;
  rating?: number | { avg?: number; count?: number };
  pricing?: { currency?: string; priceFrom?: number } | null;
  reviewSummary?: { avg?: number; count?: number };
  previewVideo?: string | null;
  category: string | null;
  status: string | null;
  averagePrice: number | null;
  estimatedDuration: number | null;
  provinceId: number;
  services?: HotelService[];
  reviewsData?: ReviewsData;
  weatherCurrent?: WeatherData;
  travelTimeFromHanoi?: string;
  coordinates?: { lat: number; lng: number };
  mapScreenshot?: string;
}

/**
 * Danh sách mẹo du lịch cố định để đảm bảo nội dung luôn đầy đủ
 */
export const DEFAULT_TRAVEL_TIPS = [
  { 
    icon: "MapPin", 
    title: "Vị trí & Di chuyển", 
    content: "Nên sử dụng các ứng dụng đặt xe như Grab để có giá minh bạch. Giờ cao điểm thường từ 17:00 - 19:00, hãy sắp xếp lịch trình sớm hơn để tránh kẹt xe." 
  },
  { 
    icon: "Wallet", 
    title: "Giá và Thanh toán", 
    content: "Phần lớn các cửa hàng và khách sạn đều chấp nhận chuyển khoản hoặc thẻ. Tuy nhiên, hãy mang theo một ít tiền mặt khi đi mua sắm tại các chợ truyền thống hoặc quán ăn nhỏ." 
  },
  { 
    icon: "ShieldCheck", 
    title: "An toàn & Quy định", 
    content: "Luôn bảo quản tư trang cẩn thận ở nơi đông người. Hãy mặc trang phục kín đáo, lịch sự khi tham quan các khu vực đền chùa hoặc di tích lịch sử tâm linh." 
  },
  { 
    icon: "Sun", 
    title: "Thời tiết & Tiện ích", 
    content: "Kiểm tra dự báo thời tiết trước khi khởi hành. Đừng quên mang theo ô/dù, kem chống nắng và sạc dự phòng để đảm bảo trải nghiệm không bị gián đoạn." 
  },
  { 
    icon: "Coffee", 
    title: "Ẩm thực bản địa", 
    content: "Hãy thử các món ăn đặc sản tại những quán có đông người bản địa lui tới. Lưu ý sử dụng nước đóng chai thay vì nước máy trực tiếp để bảo vệ sức khỏe." 
  },
  { 
    icon: "Camera", 
    title: "Chụp ảnh & Kỷ niệm", 
    content: "Thời điểm 'giờ vàng' để có những bức ảnh đẹp nhất là lúc bình minh (5:30) hoặc hoàng hôn (17:30). Hãy tôn trọng không gian riêng của người dân địa phương khi chụp ảnh." 
  }
];

export interface PaginatedData<T> {
  content: T[];
  page: {
    size: number;
    number: number;
    totalElements: number;
    totalPages: number;
  };
}


/**
 * Mapper chuyển đổi dữ liệu từ BackendHotel sang định dạng Destination đầy đủ (dùng cho DestinationDetail)
 * Các trường thiếu sẽ được điền giá trị mặc định "Đang cập nhật"
 */
export const mapBackendHotelToFullDestination = (hotel: BackendHotel | null | undefined): Destination => {
  if (!hotel) {
    return {
      id: "error",
      name: "BE trả về dữ liệu null/undefined",
      location: "BE đang thiếu location",
      heroImage: "https://placehold.co/1920x1080?text=Dữ+liệu+trống",
      rating: "0",
      reviews: "0",
      distance: "N/A",
      price: "N/A",
      time: "N/A",
      category: "N/A",
      description: "Không có mô tả từ Backend.",
      gallery: [],
      services: [],
      reviewsData: { average: 0, total: 0, breakdown: [], list: [] },
      travelTips: [],
      weatherCurrent: { temp: 0, description: "N/A", icon: "Cloud" },
      travelTimeFromHanoi: "N/A",
      coordinates: { lat: 0, lng: 0 },
      locationRaw: "",
      mapScreenshot: "",
      quickInfo: []
    };
  }

  return {
    id: hotel.id.toString(),
    name: hotel.name || "Khách sạn chưa cập nhật tên",
    location: hotel.addressDetailed || hotel.location || "Đang cập nhật vị trí",
    heroImage: hotel.imageUrl || "https://placehold.co/1920x1080?text=Hình+ảnh+đang+cập+nhật",
    rating: (hotel.rating || 0).toString(),
    reviews: hotel.reviewCount?.toString() || "0",
    distance: "Thông tin đang cập nhật",
    price: hotel.averagePrice ? `${hotel.averagePrice.toLocaleString()}đ` : "Liên hệ",
    time: hotel.estimatedDuration 
      ? (hotel.estimatedDuration >= 60 
          ? `${Math.round(hotel.estimatedDuration / 60)} giờ` 
          : `${hotel.estimatedDuration} phút`)
      : "Đang cập nhật",
    category: hotel.category || "LUXURY",
    description: hotel.description || `Thông tin chi tiết về khách sạn ${hotel.name || hotel.id} đang được cập nhật.`,
    gallery: hotel.gallery && hotel.gallery.length > 0 
      ? hotel.gallery 
      : [
          hotel.imageUrl || "https://placehold.co/800x600?text=BE+dang+thieu+imageUrl",
          "https://placehold.co/800x600?text=BE+dang+thieu+gallery+2",
          "https://placehold.co/800x600?text=BE+dang+thieu+gallery+3"
        ],
    services: [],
    reviewsData: hotel.reviewsData || {
      average: hotel.rating || 0,
      total: (hotel.reviewCount || 0),
      breakdown: [
        { stars: 5, percentage: 0 },
        { stars: 4, percentage: 0 },
        { stars: 3, percentage: 0 },
        { stars: 2, percentage: 0 },
        { stars: 1, percentage: 0 },
      ],
      list: [],
    },
    travelTips: DEFAULT_TRAVEL_TIPS,

    weatherCurrent: hotel.weatherCurrent || {
      temp: 0,
      description: "BE đang thiếu weather data",
      icon: "Cloud"
    },
    travelTimeFromHanoi: hotel.travelTimeFromHanoi || "BE đang thiếu travelTime",
    coordinates: hotel.coordinates || {
      lat: 0,
      lng: 0
    },
    locationRaw: hotel.location || "",
    mapScreenshot: hotel.mapScreenshot || "https://placehold.co/600x400?text=BE+dang+thieu+mapScreenshot",
    quickInfo: [
      { id: 1, label: "Tình trạng", value: hotel.status === "ACTIVE" ? "Đang hoạt động" : "Đóng cửa" },
      { id: 2, label: "Hạng sao", value: hotel.rating ? `${hotel.rating} sao` : "Đang cập nhật" },
      { id: 3, label: "Khu vực", value: 
          hotel.provinceId === 1 ? "Thừa Thiên Huế" : 
          hotel.provinceId === 2 ? "Đà Nẵng" : 
          hotel.provinceId === 3 ? "Quảng Nam" : "Toàn quốc" 
      },
      { id: 4, label: "Thời lượng", value: hotel.estimatedDuration ? `${hotel.estimatedDuration} phút` : "Đang cập nhật" },
    ],
  };
};

/**
 * Lấy danh sách khách sạn từ API catalog và thực hiện mapping sang HighlightItem
 * Backend hiện tại dùng /v1/catalog/items thay vì /hotels
 */
export const getHotels = async (page = 0, size = 10, provinceId?: number | string): Promise<AxiosResponse<BackendResponse<PaginatedData<HighlightItem>>>> => {
  let url = `/catalog/items?limit=${size}`;

  const response = await instance.get<BackendResponse<any>>(url);
  const data = response.data.data;

  // Lọc các items là ACCOMMODATION
  const accommodationItems = Array.isArray(data) ? data.filter((item: any) => item.type === 'ACCOMMODATION') : [];

  // Thực hiện mapping dữ liệu ngay tại service để FE dễ sử dụng
  const mappedContent: HighlightItem[] = accommodationItems.map((item: any, index: number) => {
    const location = item.location || {};
    const lat = location.lat || 0;
    const lng = location.lng || 0;

    // Lấy giá từ pricing
    const priceFrom = item.pricing?.priceFrom || 0;
    const currency = item.pricing?.currency || 'VND';

    return {
      id: index + 1,
      name: item.name || "",
      location: location.addressLine || location.city || "Đang cập nhật",
      rating: item.rating?.avg || item.reviewSummary?.avg || 0,
      reviewCount: item.rating?.count || item.reviewSummary?.count || 0,
      imageUrl: item.media?.find((media: any) => typeof media?.url === 'string')?.url || "https://placehold.co/600x400?text=Hình+ảnh+đang+cập+nhật",
      description: item.description || `Mô tả về ${item.name} đang được cập nhật.`,
      type: "bed",
      category: item.accommodationType || "khách sạn",
      averagePrice: priceFrom,
      provinceId: 0,
      previewVideo: undefined,
      status: "ACTIVE",
      latitude: lat,
      longitude: lng,
      price: formatPrice(priceFrom, currency),
      unit: currency
    };
  });

  return {
    ...response,
    data: {
      ...response.data,
      data: {
        content: mappedContent,
        count: mappedContent.length,
        page: {
          size: size,
          number: page,
          totalElements: mappedContent.length,
          totalPages: Math.ceil(mappedContent.length / size)
        }
      }
    }
  } as AxiosResponse<BackendResponse<PaginatedData<HighlightItem>>>;
};

/**
 * Lấy chi tiết khách sạn theo ID hoặc slug
 * Dùng catalog API
 */
export const getHotelDetail = async (id: string | number): Promise<AxiosResponse<BackendResponse<Destination>>> => {
  try {
    // Thử lấy theo ID hoặc slug
    const response = await instance.get<BackendResponse<any>>(`/catalog/items/${id}`);
    const itemData = response.data.data;

    if (!itemData) {
      throw new Error('Không tìm thấy dữ liệu');
    }

    // Chuyển đổi dữ liệu từ catalog item thành Destination
    const fullData: Destination = {
      id: itemData.id || id.toString(),
      name: itemData.name || "",
      description: itemData.description || `Mô tả về ${itemData.name} đang được cập nhật.`,
      location: itemData.location?.addressLine || itemData.location?.city || "Đang cập nhật",
      rating: itemData.rating?.avg || itemData.reviewSummary?.avg || 0,
      reviewCount: itemData.rating?.count || itemData.reviewSummary?.count || 0,
      imageUrl: itemData.media?.find((media: any) => typeof media?.url === 'string')?.url || "https://placehold.co/800x600?text=Hình+ảnh+đang+cập+nhật",
      gallery: Array.isArray(itemData.media) ? itemData.media.map((media: any) => media?.url).filter(Boolean) : [
        "https://placehold.co/800x600?text=Hình+ảnh+đang+cập+nhật",
        "https://placehold.co/800x600?text=Hình+ảnh+2",
        "https://placehold.co/800x600?text=Hình+ảnh+3"
      ],
      addressDetailed: itemData.location?.addressLine,
      coordinates: {
        lat: itemData.location?.lat || 0,
        lng: itemData.location?.lng || 0
      },
      averagePrice: itemData.pricing?.priceFrom || 0,
      category: itemData.accommodationType || itemData.type || "khách sạn",
      services: [],
      reviewsData: {
        average: itemData.reviewSummary?.avg || 0,
        total: itemData.reviewSummary?.count || 0,
        breakdown: [
          { stars: 5, percentage: 0 },
          { stars: 4, percentage: 0 },
          { stars: 3, percentage: 0 },
          { stars: 2, percentage: 0 },
          { stars: 1, percentage: 0 }
        ],
        list: []
      },
      weatherCurrent: {
        temp: 0,
        description: "Thời tiết đang được cập nhật",
        icon: "Cloud"
      },
      travelTimeFromHanoi: "Thời gian di chuyển đang được cập nhật",
      provinceId: 0,
      status: "ACTIVE",
      type: itemData.type === 'ACCOMMODATION' ? 'bed' :
            itemData.type === 'RESTAURANT' ? 'restaurant' : 'attraction',
      bookable: itemData.bookability === 'VIVUGO_BOOKABLE',
      pricing: itemData.pricing || { currency: 'VND', priceFrom: 0 }
    };

    return {
      ...response,
      data: {
        ...response.data,
        data: fullData
      }
    } as AxiosResponse<BackendResponse<Destination>>;
  } catch (error) {
    console.error('Error fetching hotel detail:', error);
    // Fallback đến dữ liệu tĩnh
    const fallbackData: Destination = {
      id: id.toString(),
      name: `Khách sạn ${id}`,
      description: "Mô tả đang được cập nhật",
      location: "Địa điểm đang được cập nhật",
      rating: 0,
      reviewCount: 0,
      imageUrl: "https://placehold.co/800x600?text=Hình+ảnh+đang+cập+nhật",
      gallery: ["https://placehold.co/800x600?text=Hình+ảnh+1", "https://placehold.co/800x600?text=Hình+ảnh+2"],
      addressDetailed: "Địa chỉ đang được cập nhật",
      coordinates: { lat: 0, lng: 0 },
      averagePrice: 0,
      category: "khách sạn",
      services: [],
      reviewsData: {
        average: 0,
        total: 0,
        breakdown: [
          { stars: 5, percentage: 0 },
          { stars: 4, percentage: 0 },
          { stars: 3, percentage: 0 },
          { stars: 2, percentage: 0 },
          { stars: 1, percentage: 0 }
        ],
        list: []
      },
      weatherCurrent: { temp: 0, description: "Thời tiết đang được cập nhật", icon: "Cloud" },
      travelTimeFromHanoi: "Thời gian di chuyển đang được cập nhật",
      provinceId: 0,
      status: "ACTIVE",
      type: "bed",
      bookable: false,
      pricing: { currency: 'VND', priceFrom: 0 }
    };

    return {
      data: {
        status: 200,
        message: 'OK',
        data: fallbackData
      }
    } as AxiosResponse<BackendResponse<Destination>>;
  }
}
/**
 * Tìm kiếm khách sạn theo từ khóa (Tên hoặc Vị trí)
 * Dùng catalog API với query parameter
 */
export const getHotelsByKeyword = async (keyword: string, page = 0, size = 10): Promise<AxiosResponse<BackendResponse<PaginatedData<HighlightItem>>>> => {
  const response = await instance.get<BackendResponse<any>>(
    `/catalog/items?limit=${size}&q=${encodeURIComponent(keyword)}&type=ACCOMMODATION`
  );
  const data = response.data.data;

  const mappedContent: HighlightItem[] = (Array.isArray(data) ? data : data?.content || []).filter((hotel: any) => hotel?.type === 'ACCOMMODATION').map((hotel: any) => {
    const location = hotel.location && typeof hotel.location === 'object' ? hotel.location : {};
    const imageUrl = hotel.media?.find((media: any) => typeof media?.url === 'string')?.url || hotel.imageUrl || "https://placehold.co/600x400?text=Hình+ảnh+đang+cập+nhật";
    return {
      id: typeof hotel.id === 'string' ? Math.abs(hotel.id.split('').reduce((hash, char) => hash * 31 + char.charCodeAt(0), 0)) : hotel.id,
      name: hotel.name || "Đang cập nhật",
      location: location.addressLine || location.city || (typeof hotel.location === 'string' ? hotel.location : undefined) || hotel.addressDetailed || "Đang cập nhật",
      rating: hotel.rating?.avg || hotel.reviewSummary?.avg || 0,
      reviewCount: hotel.rating?.count || hotel.reviewSummary?.count || 0,
      imageUrl,
      description: hotel.description || `Mô tả về ${hotel.name} đang được cập nhật.`,
      type: "bed",
      category: hotel.accommodationType?.toLowerCase() || "khách sạn",
      averagePrice: hotel.pricing?.priceFrom || hotel.averagePrice || 0,
      provinceId: hotel.provinceId || 0,
      previewVideo: hotel.previewVideo || undefined,
      status: hotel.status || "ACTIVE",
      latitude: location.lat,
      longitude: location.lng
    };
  });

  return {
    ...response,
    data: {
      ...response.data,
      data: {
        ...response.data.data,
        content: mappedContent
      }
    }
  } as AxiosResponse<BackendResponse<PaginatedData<HighlightItem>>>;
};
