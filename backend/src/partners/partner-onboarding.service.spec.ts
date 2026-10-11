import { BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { PartnerOnboardingService } from './partner-onboarding.service';

const USER = '33333333-3333-4333-8333-333333333333';
const ADMIN = '44444444-4444-4444-8444-444444444444';

function prismaMock() {
  const p: Record<string, any> = {
    partnerProfile: { findUnique: jest.fn(), upsert: jest.fn(), update: jest.fn(), findMany: jest.fn(), groupBy: jest.fn() },
    userRoleAssignment: { upsert: jest.fn(), deleteMany: jest.fn() },
    accommodation: { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn(), update: jest.fn(), findFirst: jest.fn() },
    listingReviewEvent: { create: jest.fn(), createMany: jest.fn() },
    restaurant: { updateMany: jest.fn() },
    listingReadinessCheck: { create: jest.fn(), findFirst: jest.fn().mockResolvedValue(null) },
    mediaAsset: { findMany: jest.fn().mockResolvedValue([]) },
    roomRate: { count: jest.fn().mockResolvedValue(0) },
    roomInventory: { count: jest.fn().mockResolvedValue(0) },
  };
  p.$transaction = jest.fn((fn: (tx: unknown) => unknown) => fn(p));
  return p;
}

const profile = (over: Record<string, unknown> = {}) => ({
  id: 'pp1', userId: USER, businessName: 'Biển Xanh Homestay', legalName: null, taxCode: null, contactEmail: null, contactPhone: '0905123456',
  status: 'PENDING', verifiedAt: null, businessType: 'HOMESTAY', city: 'Đà Nẵng', address: null, website: null, applicationNote: null,
  submittedAt: new Date(), decisionReason: null, decidedAt: null, createdAt: new Date(), ...over,
});

describe('PartnerOnboardingService — RBAC flow', () => {
  let prisma: Record<string, any>;
  let service: PartnerOnboardingService;
  beforeEach(() => {
    prisma = prismaMock();
    service = new PartnerOnboardingService(prisma as unknown as PrismaService);
  });

  it('validates the application and stores it as PENDING', async () => {
    await expect(service.apply(USER, { businessName: 'A', businessType: 'HOTEL', contactPhone: '0905123456', city: 'Huế' })).rejects.toThrow(BadRequestException);
    await expect(service.apply(USER, { businessName: 'Biển Xanh', businessType: 'CASINO', contactPhone: '0905123456', city: 'Huế' })).rejects.toThrow(BadRequestException);
    prisma.partnerProfile.findUnique.mockResolvedValue(null);
    prisma.partnerProfile.upsert.mockResolvedValue(profile());
    const result = await service.apply(USER, { businessName: 'Biển Xanh Homestay', businessType: 'homestay', contactPhone: '0905 123 456', city: 'Đà Nẵng' });
    expect(result.status).toBe('PENDING');
    expect(prisma.partnerProfile.upsert.mock.calls[0][0].create).toMatchObject({ userId: USER, status: 'PENDING', businessType: 'HOMESTAY' });
  });

  it('refuses a new application from an already-approved partner', async () => {
    prisma.partnerProfile.findUnique.mockResolvedValue({ status: 'ACTIVE' });
    await expect(service.apply(USER, { businessName: 'Biển Xanh', businessType: 'HOTEL', contactPhone: '0905123456', city: 'Huế' })).rejects.toThrow(ConflictException);
  });

  it('approving grants the PARTNER role; suspending needs a reason, revokes it and pauses live listings', async () => {
    prisma.partnerProfile.findUnique.mockResolvedValueOnce({ id: 'pp1', userId: USER, status: 'PENDING' }).mockResolvedValueOnce(profile({ status: 'ACTIVE' }));
    await service.decidePartner('pp1', ADMIN, 'APPROVE');
    expect(prisma.userRoleAssignment.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: { userId: USER, role: 'PARTNER' } }));
    expect(prisma.partnerProfile.update.mock.calls[0][0].data).toMatchObject({ status: 'ACTIVE', decidedBy: ADMIN });

    prisma.partnerProfile.findUnique.mockResolvedValueOnce({ id: 'pp1', userId: USER, status: 'ACTIVE' });
    await expect(service.decidePartner('pp1', ADMIN, 'SUSPEND')).rejects.toThrow(BadRequestException);

    prisma.partnerProfile.findUnique.mockResolvedValueOnce({ id: 'pp1', userId: USER, status: 'ACTIVE' }).mockResolvedValueOnce(profile({ status: 'SUSPENDED' }));
    prisma.accommodation.findMany.mockResolvedValue([{ id: 'acc1' }]);
    await service.decidePartner('pp1', ADMIN, 'SUSPEND', 'Vi phạm chính sách giá');
    expect(prisma.userRoleAssignment.deleteMany).toHaveBeenCalledWith({ where: { userId: USER, role: 'PARTNER' } });
    expect(prisma.accommodation.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['acc1'] } }, data: { status: 'SUSPENDED', bookability: 'DISCOVERY_ONLY' } });
    expect(prisma.restaurant.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { partnerId: 'pp1', partnerStatus: 'ACTIVE' }, data: expect.objectContaining({ partnerStatus: 'SUSPENDED', status: 'INACTIVE' }) }));
  });

  it('never approves a listing that fails the checks (e.g. no rooms, no photos)', async () => {
    prisma.accommodation.findFirst.mockResolvedValue({
      id: 'acc1', slug: 's', name: 'X', type: 'HOTEL', description: 'd', city: 'Huế', addressLine: 'a', lat: null, lng: null,
      status: 'PENDING_REVIEW', verificationStatus: 'PENDING', bookability: 'DISCOVERY_ONLY', amenities: [], checkInTime: null, checkOutTime: null,
      partner: { id: 'pp1', businessName: 'B', status: 'ACTIVE', contactPhone: null, contactEmail: null },
      roomTypes: [], policies: [], reviewEvents: [],
    });
    await expect(service.decideListing('acc1', ADMIN, 'APPROVE')).rejects.toThrow(ConflictException);
    expect(prisma.accommodation.update).not.toHaveBeenCalled();
  });
});
