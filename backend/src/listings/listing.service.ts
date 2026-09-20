import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ListingPolicy, ListingProfile, ListingStatus, ReadinessResult, RoomInventory, RoomRate, RoomType } from './listing.types';

type ListingInput = { partnerUserId: string; name: string; description: string; city: string; address: string; mediaCount?: number; amenities?: string[]; verificationStatus?: ListingProfile['verificationStatus'] };
type RoomInput = Omit<RoomType, 'id' | 'archived'>;
type RateInput = Omit<RoomRate, 'id'>;
type InventoryInput = Omit<RoomInventory, 'id' | 'version' | 'bookedUnits' | 'heldUnits'> & { bookedUnits?: number; heldUnits?: number; version?: number };
type PolicyInput = Omit<ListingPolicy, 'id'>;

@Injectable()
export class ListingService {
  private readonly listings = new Map<string, ListingProfile>();
  private readonly rooms = new Map<string, RoomType>();
  private readonly rates = new Map<string, RoomRate>();
  private readonly inventories = new Map<string, RoomInventory>();
  private readonly policies = new Map<string, ListingPolicy>();

  createListing(input: ListingInput): ListingProfile {
    if (!input.partnerUserId.trim() || !input.name.trim() || !input.city.trim() || !input.address.trim()) throw new ConflictException('Listing profile is incomplete.');
    const listing: ListingProfile = { id: randomUUID(), partnerUserId: input.partnerUserId, name: input.name.trim(), description: input.description.trim(), city: input.city.trim(), address: input.address.trim(), mediaCount: input.mediaCount ?? 0, amenities: input.amenities ?? [], verificationStatus: input.verificationStatus ?? 'PENDING', status: 'DRAFT', updatedAt: new Date().toISOString() };
    this.listings.set(listing.id, listing);
    return listing;
  }

  getListing(id: string, partnerUserId?: string): ListingProfile {
    const listing = this.listings.get(id);
    if (!listing || (partnerUserId && listing.partnerUserId !== partnerUserId)) throw new NotFoundException('Listing not found.');
    return listing;
  }

  listRoomTypes(listingId: string, partnerUserId: string): RoomType[] { this.getListing(listingId, partnerUserId); return [...this.rooms.values()].filter((room) => room.listingId === listingId && !room.archived); }
  createRoomType(input: RoomInput, partnerUserId: string): RoomType { this.getListing(input.listingId, partnerUserId); if (input.maxOccupancy <= 0 || input.totalUnits < 0 || input.maxAdults <= 0) throw new ConflictException('Room capacity and units must be valid.'); const room: RoomType = { ...input, id: randomUUID(), archived: false }; this.rooms.set(room.id, room); return room; }
  updateRoomType(id: string, partnerUserId: string, patch: Partial<Pick<RoomType, 'name' | 'description' | 'maxOccupancy' | 'maxAdults' | 'maxChildren' | 'totalUnits'>>): RoomType { const room = this.rooms.get(id); if (!room) throw new NotFoundException('Room type not found.'); this.getListing(room.listingId, partnerUserId); const next = { ...room, ...patch }; if (next.maxOccupancy <= 0 || next.totalUnits < 0) throw new ConflictException('Room capacity and units must be valid.'); this.rooms.set(id, next); return next; }

  upsertRate(input: RateInput, partnerUserId: string): RoomRate { const room = this.rooms.get(input.roomTypeId); if (!room) throw new NotFoundException('Room type not found.'); this.getListing(room.listingId, partnerUserId); if (!/^\d{4}-\d{2}-\d{2}$/.test(input.stayDate) || input.priceMinor <= 0 || input.currency !== 'VND') throw new ConflictException('Rate date, currency, or price is invalid.'); const existing = [...this.rates.values()].find((rate) => rate.roomTypeId === input.roomTypeId && rate.stayDate === input.stayDate); const rate: RoomRate = { ...input, id: existing?.id ?? randomUUID() }; this.rates.set(rate.id, rate); return rate; }
  upsertInventory(input: InventoryInput, partnerUserId: string): RoomInventory { const room = this.rooms.get(input.roomTypeId); if (!room) throw new NotFoundException('Room type not found.'); this.getListing(room.listingId, partnerUserId); const booked = input.bookedUnits ?? 0; const held = input.heldUnits ?? 0; if (!/^\d{4}-\d{2}-\d{2}$/.test(input.stayDate) || input.totalUnits < 0 || booked < 0 || held < 0 || booked + held > input.totalUnits) throw new ConflictException('Inventory units are invalid.'); const existing = [...this.inventories.values()].find((item) => item.roomTypeId === input.roomTypeId && item.stayDate === input.stayDate); if (existing && input.version !== undefined && input.version !== existing.version) throw new ConflictException('Inventory was changed by another request. Refresh before saving.'); const inventory: RoomInventory = { ...input, id: existing?.id ?? randomUUID(), bookedUnits: booked, heldUnits: held, version: (existing?.version ?? 0) + 1 }; this.inventories.set(inventory.id, inventory); return inventory; }

  upsertPolicy(input: PolicyInput, partnerUserId: string): ListingPolicy { this.getListing(input.listingId, partnerUserId); if (!input.title.trim() || !input.description.trim()) throw new ConflictException('Policy title and description are required.'); const existing = [...this.policies.values()].find((policy) => policy.listingId === input.listingId && policy.type === input.type); const policy: ListingPolicy = { ...input, id: existing?.id ?? randomUUID() }; this.policies.set(policy.id, policy); return policy; }

  readiness(listingId: string, partnerUserId: string): ReadinessResult { const listing = this.getListing(listingId, partnerUserId); const rooms = this.listRoomTypes(listingId, partnerUserId); const roomIds = new Set(rooms.map((room) => room.id)); const hasFutureInventory = [...this.inventories.values()].some((item) => roomIds.has(item.roomTypeId) && item.stayDate >= new Date().toISOString().slice(0, 10) && item.status === 'OPEN' && item.totalUnits > 0); const hasPrice = [...this.rates.values()].some((rate) => roomIds.has(rate.roomTypeId) && rate.stayDate >= new Date().toISOString().slice(0, 10) && rate.priceMinor > 0); const hasPolicy = [...this.policies.values()].some((policy) => policy.listingId === listingId); const checks: Array<[ReadinessResult['failedRules'][number]['key'], string, boolean, string]> = [['PROFILE', 'Hồ sơ lưu trú', Boolean(listing.name && listing.description && listing.city && listing.address), 'Bổ sung tên, mô tả, thành phố và địa chỉ.'], ['MEDIA', 'Ảnh lưu trú', listing.mediaCount > 0, 'Tải lên ít nhất một ảnh đã kiểm duyệt.'], ['ROOM', 'Loại phòng', rooms.length > 0, 'Tạo ít nhất một loại phòng.'], ['FUTURE_INVENTORY', 'Inventory tương lai', hasFutureInventory, 'Mở inventory cho ít nhất một ngày tương lai.'], ['PRICE', 'Giá phòng', hasPrice, 'Thiết lập giá VND cho ngày tương lai.'], ['POLICY', 'Chính sách', hasPolicy, 'Thiết lập ít nhất một policy.'], ['VERIFIED_PARTNER', 'Partner đã xác minh', listing.verificationStatus === 'VERIFIED', 'Claim/partner verification phải được admin duyệt.']]; const failedRules = checks.filter(([, , passed]) => !passed).map(([key, label, , message]) => ({ key, label, message })); const result: ReadinessResult = { listingId, passed: failedRules.length === 0, failedRules, checkedAt: new Date().toISOString() }; if (result.passed) { listing.readinessPassedAt = result.checkedAt; listing.updatedAt = result.checkedAt; } return result; }

  activate(listingId: string, partnerUserId: string): ListingProfile { const listing = this.getListing(listingId, partnerUserId); const result = this.readiness(listingId, partnerUserId); if (!result.passed) throw new ConflictException(`Listing is not ready: ${result.failedRules.map((rule) => rule.key).join(', ')}`); if (listing.verificationStatus !== 'VERIFIED') throw new ConflictException('Partner verification is required before activation.'); listing.status = 'ACTIVE'; listing.updatedAt = new Date().toISOString(); return listing; }
  suspend(listingId: string, partnerUserId: string): ListingProfile { const listing = this.getListing(listingId, partnerUserId); listing.status = 'SUSPENDED'; listing.updatedAt = new Date().toISOString(); return listing; }
}
