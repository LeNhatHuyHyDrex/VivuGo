import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { ClaimController } from './claim.controller';
import { ClaimService } from './claim.service';
import { PartnerClaim } from './claim.types';

const USER_ID = '33333333-3333-4333-8333-333333333333';
const CLAIM_ID = '11111111-1111-4111-8111-111111111111';

const user = { id: USER_ID } as AuthenticatedUser;

function claim(over: Partial<PartnerClaim> = {}): PartnerClaim {
  return {
    id: CLAIM_ID,
    partnerUserId: USER_ID,
    placeId: 'google-place-1',
    placeProvider: 'GOOGLE_PLACES',
    status: 'DRAFT',
    evidence: [],
    createdAt: '2026-09-20T00:00:00.000Z',
    updatedAt: '2026-09-20T00:00:00.000Z',
    ...over,
  };
}

describe('ClaimController evidence upload', () => {
  const addEvidence = jest.fn();
  const create = jest.fn();
  const get = jest.fn();
  const submit = jest.fn();
  const controller = new ClaimController({
    addEvidence,
    create,
    get,
    submit,
  } as unknown as ClaimService);

  beforeEach(() => jest.clearAllMocks());

  it('forwards the multipart file and kind to the service with the token-derived partner', async () => {
    addEvidence.mockResolvedValue(claim());
    const buffer = Buffer.from('%PDF-demo');

    const response = await controller.attachEvidence(
      user,
      CLAIM_ID,
      { kind: 'BUSINESS_LICENSE' },
      { originalname: 'license.pdf', mimetype: 'application/pdf', size: buffer.length, buffer }
    );

    expect(addEvidence).toHaveBeenCalledWith(CLAIM_ID, USER_ID, {
      kind: 'BUSINESS_LICENSE',
      originalFilename: 'license.pdf',
      mimeType: 'application/pdf',
      sizeBytes: buffer.length,
      content: buffer,
    });
    expect(response.data.id).toBe(CLAIM_ID);
  });

  it('rejects a request without a file part', async () => {
    await expect(
      controller.attachEvidence(user, CLAIM_ID, { kind: 'OTHER' }, undefined)
    ).rejects.toThrow(BadRequestException);
    expect(addEvidence).not.toHaveBeenCalled();
  });

  it('propagates the ownership 404 from the service', async () => {
    addEvidence.mockRejectedValue(new NotFoundException('Claim not found.'));
    await expect(
      controller.attachEvidence(
        user,
        CLAIM_ID,
        { kind: 'OTHER' },
        { originalname: 'x.pdf', mimetype: 'application/pdf', size: 5, buffer: Buffer.alloc(5) }
      )
    ).rejects.toThrow(NotFoundException);
  });

  it('scopes create, get and submit to the authenticated user id', async () => {
    create.mockResolvedValue(claim());
    get.mockResolvedValue(claim());
    submit.mockResolvedValue(claim({ status: 'SUBMITTED' }));

    await controller.create(user, { place_id: 'google-place-1' });
    await controller.get(user, CLAIM_ID);
    await controller.submit(user, CLAIM_ID, { consent_at: '2026-09-20T02:00:00.000Z' });

    expect(create).toHaveBeenCalledWith({
      partnerUserId: USER_ID,
      placeId: 'google-place-1',
      placeProvider: 'GOOGLE_PLACES',
    });
    expect(get).toHaveBeenCalledWith(CLAIM_ID, USER_ID);
    expect(submit).toHaveBeenCalledWith(CLAIM_ID, USER_ID, '2026-09-20T02:00:00.000Z');
  });
});
