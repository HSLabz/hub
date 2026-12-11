import type { PublicationPlatform } from './calendar';
import type { ContentStatus } from './editorial';
import type { Goal, MetricPlatform } from './goals';
import type { SocialNetworkSetting } from './settings';

export interface CockpitWeekInfo {
  weekNumber: number;
  startIso: string;
  endIso: string;
}

export interface CockpitPlatformSnapshot {
  followersCount: number;
  followersDelta: number | null;
  recordedAt: string;
}

export interface CockpitPublicationStats {
  publishedThisMonthCount: number;
  publishedThisWeekCount: number;
  weeklyTargetCount: number | null;
  activePublicationGoals: Goal[];
}

export interface CockpitNextPublication {
  id: string;
  contentItemId: string;
  contentTitle: string;
  contentStatus: ContentStatus;
  platform: PublicationPlatform;
  scheduledAt: string;
  missingItems: string[];
  isReady: boolean;
}

export interface CockpitNextShootSession {
  id: string;
  title: string;
  scheduledAt: string;
  location: string | null;
  remainingShotsCount: number;
  uncheckedGearCount: number;
}

export interface CockpitSummary {
  weekInfo: CockpitWeekInfo;
  enabledPlatforms: MetricPlatform[];
  socialNetworks: SocialNetworkSetting[];
  followerGoals: Goal[];
  latestSnapshotsByPlatform: Record<MetricPlatform, CockpitPlatformSnapshot | null>;
  publicationStats: CockpitPublicationStats;
  nextPublication: CockpitNextPublication | null;
  nextShootSession: CockpitNextShootSession | null;
  upcomingMajorGoals: Goal[];
}
