import React from "react";
import { Waves, Buildings, HouseLine, Money, TrendUp, Crown } from "phosphor-react";
import type { Province, BudgetOption } from "./Hero.types";

export const VIETNAM_PROVINCES: Province[] = [
  { id: "2", name: "Đà Nẵng", desc: "Thành phố của những cây cầu", icon: <Waves color="#0ea5e9" weight="bold" /> },
  { id: "1", name: "Thừa Thiên Huế", desc: "Cố đô cổ kính, trầm mặc", icon: <Buildings color="#a855f7" weight="bold" /> },
  { id: "3", name: "Quảng Nam", desc: "Phố cổ Hội An & Mỹ Sơn", icon: <HouseLine color="#f59e0b" weight="bold" /> },
];

/** Khu vực/điểm đến phổ biến ngoài danh sách tỉnh; id = chính tên để Planner dùng nguyên văn. */
export const POPULAR_AREAS: Province[] = [
  { id: "Đà Lạt", name: "Đà Lạt", desc: "Thành phố ngàn thông, se lạnh", icon: <HouseLine color="#22c55e" weight="bold" /> },
  { id: "Hội An", name: "Hội An", desc: "Phố cổ đèn lồng", icon: <HouseLine color="#f59e0b" weight="bold" /> },
  { id: "Sơn Trà", name: "Sơn Trà", desc: "Bán đảo xanh bên bờ biển Đà Nẵng", icon: <Waves color="#0ea5e9" weight="bold" /> },
  { id: "Mỹ Sơn", name: "Mỹ Sơn", desc: "Thánh địa Chăm cổ, Quảng Nam", icon: <Buildings color="#a855f7" weight="bold" /> },
  { id: "Bà Nà", name: "Bà Nà", desc: "Khu du lịch trên đỉnh núi, Đà Nẵng", icon: <Buildings color="#22c55e" weight="bold" /> },
];

export const ALL_DESTINATIONS: Province[] = [...VIETNAM_PROVINCES, ...POPULAR_AREAS];

export const BUDGET_OPTIONS: BudgetOption[] = [
  { value: "Dưới 5 triệu", label: "Tiết kiệm", icon: <Money color="#22c55e" />, desc: "Dưới 5 triệu VNĐ" },
  { value: "5 - 10 triệu", label: "Tiêu chuẩn", icon: <TrendUp color="#3b82f6" />, desc: "Từ 5 - 10 triệu VNĐ" },
  { value: "10 - 20 triệu", label: "Thoải mái", icon: <TrendUp color="#8b5cf6" />, desc: "Từ 10 - 20 triệu VNĐ" },
  { value: "Trên 20 triệu", label: "Cao cấp", icon: <Crown color="#f59e0b" />, desc: "Trên 20 triệu VNĐ" },
];
