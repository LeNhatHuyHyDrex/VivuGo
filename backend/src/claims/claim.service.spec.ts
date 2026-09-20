import { ConflictException, NotFoundException } from '@nestjs/common';
import { ClaimService } from './claim.service';

describe('ClaimService', () => {
  let service: ClaimService;
  const pdf = Buffer.from('%PDF-demo-evidence');

  beforeEach(() => { service = new ClaimService(); });

  it('creates a claim and records an audit event', () => {
    const claim = service.create({ partnerUserId: 'partner-1', placeId: 'google-place-1', placeProvider: 'GOOGLE_PLACES' });
    expect(claim.status).toBe('DRAFT');
    expect(service.auditEvents()).toHaveLength(1);
    expect(service.auditEvents()[0].action).toBe('CREATED');
  });

  it('blocks duplicate active claims for the same Place ID', () => {
    service.create({ partnerUserId: 'partner-1', placeId: 'google-place-1', placeProvider: 'GOOGLE_PLACES' });
    expect(() => service.create({ partnerUserId: 'partner-2', placeId: 'google-place-1', placeProvider: 'GOOGLE_PLACES' })).toThrow(ConflictException);
  });

  it('keeps claim ownership private and returns not found cross-scope', () => {
    const claim = service.create({ partnerUserId: 'partner-1', placeId: 'google-place-1', placeProvider: 'GOOGLE_PLACES' });
    expect(() => service.get(claim.id, 'partner-2')).toThrow(NotFoundException);
  });

  it('validates evidence metadata and hashes private content', () => {
    const claim = service.create({ partnerUserId: 'partner-1', placeId: 'google-place-1', placeProvider: 'GOOGLE_PLACES' });
    const updated = service.addEvidence(claim.id, 'partner-1', { kind: 'BUSINESS_LICENSE', originalFilename: 'license.pdf', mimeType: 'application/pdf', sizeBytes: pdf.length, content: pdf });
    expect(updated.evidence[0].private).toBe(true);
    expect(updated.evidence[0].sha256).toHaveLength(64);
    expect(updated.evidence[0].objectKey).toContain(`private/claims/${claim.id}/`);
  });

  it('requires evidence and consent before submit, then supports admin review', () => {
    const claim = service.create({ partnerUserId: 'partner-1', placeId: 'google-place-1', placeProvider: 'GOOGLE_PLACES' });
    expect(() => service.submit(claim.id, 'partner-1', new Date().toISOString())).toThrow('evidence');
    service.addEvidence(claim.id, 'partner-1', { kind: 'BUSINESS_LICENSE', originalFilename: 'license.pdf', mimeType: 'application/pdf', sizeBytes: pdf.length, content: pdf });
    expect(() => service.submit(claim.id, 'partner-1', '')).toThrow('consent');
    service.submit(claim.id, 'partner-1', new Date().toISOString());
    const approved = service.review(claim.id, 'admin-1', 'APPROVED');
    expect(approved.status).toBe('APPROVED');
  });

  it('requires a reason for rejection', () => {
    const claim = service.create({ partnerUserId: 'partner-1', placeId: 'google-place-1', placeProvider: 'GOOGLE_PLACES' });
    service.addEvidence(claim.id, 'partner-1', { kind: 'BUSINESS_LICENSE', originalFilename: 'license.pdf', mimeType: 'application/pdf', sizeBytes: pdf.length, content: pdf });
    service.submit(claim.id, 'partner-1', new Date().toISOString());
    expect(() => service.review(claim.id, 'admin-1', 'REJECTED')).toThrow('reason');
  });
});
