import { ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { ClaimService } from './claim.service';

const USER_ID = '33333333-3333-4333-8333-333333333333';
const PARTNER_ID = '44444444-4444-4444-8444-444444444444';
const PLACE_ID = '55555555-5555-4555-8555-555555555555';
const CLAIM_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_ID = '66666666-6666-4666-8666-666666666666';
const EVIDENCE_ID = '77777777-7777-4777-8777-777777777777';
const MEDIA_ID = '88888888-8888-4888-8888-888888888888';

const SHA256 = 'a'.repeat(64);

function configWith(values: Record<string, string | undefined>): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

/** Minimal ClaimEvidence row with the mediaAsset relation the include loads. */
function evidenceRow(over: Record<string, unknown> = {}) {
  return {
    id: EVIDENCE_ID,
    claimId: CLAIM_ID,
    mediaAssetId: MEDIA_ID,
    evidenceType: 'BUSINESS_LICENSE',
    note: JSON.stringify({
      originalFilename: 'license.pdf',
      mimeType: 'application/pdf',
      sha256: SHA256,
    }),
    gpsLat: null,
    gpsLng: null,
    capturedAt: null,
    createdAt: new Date('2026-09-20T01:00:00.000Z'),
    mediaAsset: {
      id: MEDIA_ID,
      ownerType: 'CLAIM',
      ownerId: CLAIM_ID,
      cloudinaryPublicId: `private/claims/${CLAIM_ID}/object`,
      secureUrl: `private/claims/${CLAIM_ID}/object`,
      resourceType: 'application/pdf',
      format: 'pdf',
      bytes: 19n,
      moderationState: 'NONE',
      uploadedBy: USER_ID,
      createdAt: new Date('2026-09-20T01:00:00.000Z'),
      deletedAt: null,
    },
    ...over,
  };
}

/** Minimal AccommodationClaim row with the relations ClaimService loads. */
function claimRow(over: Record<string, unknown> = {}) {
  return {
    id: CLAIM_ID,
    partnerId: PARTNER_ID,
    placeId: PLACE_ID,
    googlePlaceId: 'google-place-1',
    accommodationId: null,
    status: 'DRAFT',
    submittedAt: null,
    decidedAt: null,
    decidedBy: null,
    decisionReason: null,
    conflictWithClaimId: null,
    createdAt: new Date('2026-09-20T00:00:00.000Z'),
    updatedAt: new Date('2026-09-20T00:00:00.000Z'),
    partner: { userId: USER_ID },
    place: { id: PLACE_ID, externalId: 'google-place-1' },
    evidence: [],
    reviewEvents: [],
    ...over,
  };
}

function createPrismaMock() {
  const prisma: Record<string, any> = {
    user: { findUnique: jest.fn() },
    partnerProfile: { findUnique: jest.fn(), create: jest.fn() },
    place: { findFirst: jest.fn() },
    accommodationClaim: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    claimEvidence: { count: jest.fn(), create: jest.fn() },
    claimReviewEvent: { create: jest.fn(), findMany: jest.fn() },
    mediaAsset: { create: jest.fn() },
    auditLog: { create: jest.fn() },
  };
  prisma.$transaction = jest.fn((arg: any) =>
    typeof arg === 'function' ? arg(prisma) : Promise.all(arg)
  );
  return prisma;
}

describe('ClaimService (Prisma-backed)', () => {
  let prisma: Record<string, any>;
  let service: ClaimService;
  const pdf = Buffer.from('%PDF-demo-evidence');

  beforeEach(() => {
    prisma = createPrismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: USER_ID });
    prisma.partnerProfile.findUnique.mockResolvedValue({ id: PARTNER_ID });
    prisma.place.findFirst.mockResolvedValue({ id: PLACE_ID, externalId: 'google-place-1' });
    prisma.accommodationClaim.findFirst.mockResolvedValue(null);
    prisma.accommodationClaim.findUnique.mockResolvedValue(claimRow());
    prisma.accommodationClaim.create.mockResolvedValue(claimRow());
    prisma.accommodationClaim.update.mockResolvedValue(claimRow());
    prisma.claimEvidence.count.mockResolvedValue(0);
    prisma.claimEvidence.create.mockResolvedValue({ id: EVIDENCE_ID });
    prisma.mediaAsset.create.mockResolvedValue({ id: MEDIA_ID });
    prisma.claimReviewEvent.create.mockResolvedValue({ id: 'audit-1' });
    prisma.claimReviewEvent.findMany.mockResolvedValue([]);
    prisma.auditLog.create.mockResolvedValue({ id: 'audit-log-1' });
    service = new ClaimService(prisma as unknown as PrismaService, configWith({}));
  });

  it('creates a claim and records an audit event', async () => {
    prisma.claimReviewEvent.findMany.mockResolvedValue([
      {
        claimId: CLAIM_ID,
        actorId: USER_ID,
        action: 'CREATED',
        createdAt: new Date('2026-09-20T00:00:00.000Z'),
      },
    ]);

    const claim = await service.create({
      partnerUserId: USER_ID,
      placeId: 'google-place-1',
      placeProvider: 'GOOGLE_PLACES',
    });

    expect(claim.status).toBe('DRAFT');
    expect(claim.placeId).toBe('google-place-1');
    expect(prisma.accommodationClaim.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          partnerId: PARTNER_ID,
          placeId: PLACE_ID,
          googlePlaceId: 'google-place-1',
          status: 'DRAFT',
        }),
      })
    );
    const events = await service.auditEvents();
    expect(events).toHaveLength(1);
    expect(events[0].action).toBe('CREATED');
    expect(events[0].actorUserId).toBe(USER_ID);
  });

  it('blocks duplicate active claims for the same Place ID', async () => {
    prisma.accommodationClaim.findFirst.mockResolvedValue({ id: 'existing-claim' });
    await expect(
      service.create({
        partnerUserId: USER_ID,
        placeId: 'google-place-1',
        placeProvider: 'GOOGLE_PLACES',
      })
    ).rejects.toThrow(ConflictException);
    expect(prisma.accommodationClaim.create).not.toHaveBeenCalled();
  });

  it('requires a catalogued Place and a persisted user', async () => {
    prisma.place.findFirst.mockResolvedValue(null);
    await expect(
      service.create({
        partnerUserId: USER_ID,
        placeId: 'google-place-1',
        placeProvider: 'GOOGLE_PLACES',
      })
    ).rejects.toThrow('not catalogued');

    prisma.place.findFirst.mockResolvedValue({ id: PLACE_ID, externalId: 'google-place-1' });
    await expect(
      service.create({
        partnerUserId: 'partner-1',
        placeId: 'google-place-1',
        placeProvider: 'GOOGLE_PLACES',
      })
    ).rejects.toThrow('persisted user');
  });

  it('keeps claim ownership private and returns not found cross-scope', async () => {
    await expect(service.get(CLAIM_ID, 'other-user')).rejects.toThrow(NotFoundException);
    await expect(service.get(CLAIM_ID, USER_ID)).resolves.toMatchObject({
      id: CLAIM_ID,
      partnerUserId: USER_ID,
    });
  });

  it('validates evidence metadata and hashes private content', async () => {
    prisma.accommodationClaim.findUnique
      .mockResolvedValueOnce(claimRow())
      .mockResolvedValueOnce(claimRow({ evidence: [evidenceRow()] }));

    const updated = await service.addEvidence(CLAIM_ID, USER_ID, {
      kind: 'BUSINESS_LICENSE',
      originalFilename: 'license.pdf',
      mimeType: 'application/pdf',
      sizeBytes: pdf.length,
      content: pdf,
    });

    expect(updated.evidence[0].private).toBe(true);
    expect(updated.evidence[0].sha256).toHaveLength(64);
    expect(updated.evidence[0].objectKey).toContain(`private/claims/${CLAIM_ID}/`);
    expect(prisma.claimEvidence.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          claimId: CLAIM_ID,
          evidenceType: 'BUSINESS_LICENSE',
          note: expect.stringContaining('license.pdf'),
        }),
      })
    );
    expect(prisma.mediaAsset.create).toHaveBeenCalled();
  });

  it('rejects evidence that exceeds the limit or mismatches metadata', async () => {
    await expect(
      service.addEvidence(CLAIM_ID, USER_ID, {
        kind: 'OTHER',
        originalFilename: 'big.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 11 * 1024 * 1024,
        content: Buffer.alloc(1),
      })
    ).rejects.toThrow('10 MB');
    await expect(
      service.addEvidence(CLAIM_ID, USER_ID, {
        kind: 'OTHER',
        originalFilename: 'photo.png',
        mimeType: 'application/pdf',
        sizeBytes: pdf.length,
        content: pdf,
      })
    ).rejects.toThrow('MIME');
    expect(prisma.claimEvidence.create).not.toHaveBeenCalled();
  });

  it('rejects content whose magic bytes do not match the declared MIME type', async () => {
    await expect(
      service.addEvidence(CLAIM_ID, USER_ID, {
        kind: 'OTHER',
        originalFilename: 'photo.png',
        mimeType: 'image/png',
        sizeBytes: pdf.length,
        content: pdf,
      })
    ).rejects.toThrow('content does not match');
    expect(prisma.mediaAsset.create).not.toHaveBeenCalled();
  });

  it('rejects an unrecognized declared MIME type without crashing', async () => {
    await expect(
      service.addEvidence(CLAIM_ID, USER_ID, {
        kind: 'OTHER',
        originalFilename: 'license.pdf',
        mimeType: 'application/octet-stream' as never,
        sizeBytes: pdf.length,
        content: pdf,
      })
    ).rejects.toThrow('MIME');
    expect(prisma.claimEvidence.create).not.toHaveBeenCalled();
  });

  it('honours UPLOAD_MAX_SIZE_MB for the evidence limit', async () => {
    const sized = new ClaimService(
      prisma as unknown as PrismaService,
      configWith({ UPLOAD_MAX_SIZE_MB: '1' })
    );
    const twoMb = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(2 * 1024 * 1024)]);
    await expect(
      sized.addEvidence(CLAIM_ID, USER_ID, {
        kind: 'OTHER',
        originalFilename: 'report.pdf',
        mimeType: 'application/pdf',
        sizeBytes: twoMb.length,
        content: twoMb,
      })
    ).rejects.toThrow('1 MB');
  });

  it('caps the number of evidence files per claim', async () => {
    const full = Array.from({ length: 10 }, () => evidenceRow());
    prisma.accommodationClaim.findUnique.mockResolvedValue(claimRow({ evidence: full }));

    await expect(
      service.addEvidence(CLAIM_ID, USER_ID, {
        kind: 'OTHER',
        originalFilename: 'license.pdf',
        mimeType: 'application/pdf',
        sizeBytes: pdf.length,
        content: pdf,
      })
    ).rejects.toThrow('at most 10');
    expect(prisma.mediaAsset.create).not.toHaveBeenCalled();
  });

  it('requires evidence and consent before submit, then supports admin review', async () => {
    await expect(service.submit(CLAIM_ID, USER_ID, new Date().toISOString())).rejects.toThrow(
      'evidence'
    );

    prisma.claimEvidence.count.mockResolvedValue(1);
    await expect(service.submit(CLAIM_ID, USER_ID, '')).rejects.toThrow('consent');

    prisma.accommodationClaim.findUnique
      .mockResolvedValueOnce(
        claimRow({ status: 'SUBMITTED', submittedAt: new Date('2026-09-20T02:00:00.000Z') })
      )
      .mockResolvedValueOnce(
        claimRow({
          status: 'APPROVED',
          decidedAt: new Date('2026-09-20T03:00:00.000Z'),
          decidedBy: ADMIN_ID,
        })
      );

    const approved = await service.review(CLAIM_ID, ADMIN_ID, 'APPROVED');
    expect(approved.status).toBe('APPROVED');
    expect(prisma.accommodationClaim.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: CLAIM_ID },
        data: expect.objectContaining({ status: 'APPROVED', decidedBy: ADMIN_ID }),
      })
    );
  });

  it('persists submit state and stores the consent timestamp on the audit event', async () => {
    prisma.claimEvidence.count.mockResolvedValue(1);
    prisma.accommodationClaim.findUnique
      .mockResolvedValueOnce(claimRow())
      .mockResolvedValueOnce(
        claimRow({ status: 'SUBMITTED', submittedAt: new Date('2026-09-20T02:00:00.000Z') })
      );

    const submitted = await service.submit(CLAIM_ID, USER_ID, '2026-09-20T02:00:00.000Z');

    expect(submitted.status).toBe('SUBMITTED');
    expect(prisma.accommodationClaim.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'SUBMITTED' }) })
    );
    expect(prisma.claimReviewEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'SUBMITTED', note: '2026-09-20T02:00:00.000Z' }),
      })
    );
  });

  it('requires a reason for rejection', async () => {
    prisma.accommodationClaim.findUnique.mockResolvedValue(claimRow({ status: 'SUBMITTED' }));
    await expect(service.review(CLAIM_ID, ADMIN_ID, 'REJECTED')).rejects.toThrow('reason');
    expect(prisma.accommodationClaim.update).not.toHaveBeenCalled();
  });

  it('lists every claim for the admin queue, newest first', async () => {
    prisma.accommodationClaim.findMany.mockResolvedValue([
      claimRow({ id: 'claim-2', status: 'SUBMITTED' }),
      claimRow(),
    ]);

    const claims = await service.listAll();

    expect(claims).toHaveLength(2);
    expect(claims[0].id).toBe('claim-2');
    expect(prisma.accommodationClaim.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { createdAt: 'desc' } })
    );
  });

  it('records an audit log entry for every admin decision', async () => {
    prisma.accommodationClaim.findUnique.mockResolvedValue(
      claimRow({ status: 'SUBMITTED', submittedAt: new Date('2026-09-20T02:00:00.000Z') })
    );

    await service.review(CLAIM_ID, ADMIN_ID, 'REJECTED', 'Evidence does not match the Place ID.');

    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorId: ADMIN_ID,
          action: 'claim.reject.global',
          targetType: 'AccommodationClaim',
          targetId: CLAIM_ID,
          after: { status: 'REJECTED', reason: 'Evidence does not match the Place ID.' },
        }),
      })
    );
  });

  it('requests more information, keeps the claim resubmittable and audits the decision', async () => {
    prisma.accommodationClaim.findUnique
      .mockResolvedValueOnce(claimRow({ status: 'SUBMITTED' }))
      .mockResolvedValueOnce(
        claimRow({ status: 'NEED_MORE_INFO', decisionReason: 'Add a 2026 business license.' })
      );

    const claim = await service.requestInfo(CLAIM_ID, ADMIN_ID, '  Add a 2026 business license.  ');

    expect(prisma.accommodationClaim.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: CLAIM_ID },
        data: expect.objectContaining({
          status: 'NEED_MORE_INFO',
          decisionReason: 'Add a 2026 business license.',
        }),
      })
    );
    expect(prisma.claimReviewEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'REQUESTED_INFO', toStatus: 'NEED_MORE_INFO' }),
      })
    );
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'claim.request_info.global' }),
      })
    );
    // NEED_MORE_INFO maps back to the reviewable domain status for the portal.
    expect(claim.status).toBe('IN_REVIEW');
  });

  it('rejects a request-info decision without a reason', async () => {
    prisma.accommodationClaim.findUnique.mockResolvedValue(claimRow({ status: 'SUBMITTED' }));
    await expect(service.requestInfo(CLAIM_ID, ADMIN_ID, '   ')).rejects.toThrow('reason');
    expect(prisma.accommodationClaim.update).not.toHaveBeenCalled();
  });

  it('does not review a claim that is still a draft', async () => {
    prisma.accommodationClaim.findUnique.mockResolvedValue(claimRow({ status: 'DRAFT' }));
    await expect(service.review(CLAIM_ID, ADMIN_ID, 'APPROVED')).rejects.toThrow(ConflictException);
    await expect(service.requestInfo(CLAIM_ID, ADMIN_ID, 'need more')).rejects.toThrow(
      ConflictException
    );
  });
});
