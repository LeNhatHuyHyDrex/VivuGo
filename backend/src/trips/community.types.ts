import { Trip } from './trip.types';

export type SocialReaction = 'LIKE' | 'FOLLOW' | 'RATE';
export type ReportTarget = 'TRIP' | 'COMMENT' | 'REVIEW' | 'USER';
export type ReportStatus = 'OPEN' | 'REVIEWING' | 'RESOLVED' | 'DISMISSED';

export interface CommunityComment { id: string; tripId: string; authorId: string; body: string; createdAt: string; hidden: boolean; authorName?: string; authorAvatar?: string; }
export interface CommunityEntry { trip: Trip; likeCount: number; commentCount: number; followerCount: number; viewerLiked: boolean; viewerFollowing: boolean; averageRating?: number; ratingCount?: number; viewerRating?: number; authorName?: string; authorAvatar?: string; }
export interface CommunityReport { id: string; reporterId: string; target: ReportTarget; targetId: string; reason: string; status: ReportStatus; createdAt: string; }
