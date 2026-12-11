import type { H3Event } from 'h3';
import { createContentItemRepository } from '../repositories/content-item.repository';
import { createGearItemRepository } from '../repositories/gear-item.repository';
import { createGoalRepository } from '../repositories/goal.repository';
import { createMetricSnapshotRepository } from '../repositories/metric-snapshot.repository';
import { createPublicationSlotRepository } from '../repositories/publication-slot.repository';
import { createShootSessionRepository } from '../repositories/shoot-session.repository';
import { createSocialNetworkSettingsRepository } from '../repositories/social-network-settings.repository';
import { createUserRepository } from '../repositories/user.repository';
import { createAuthService } from '../services/auth.service';
import { createCalendarService } from '../services/calendar.service';
import { createCockpitService } from '../services/cockpit.service';
import { createEditorialService } from '../services/editorial.service';
import { createGearService } from '../services/gear.service';
import { createGoalsService } from '../services/goals.service';
import { createHealthService } from '../services/health.service';
import { createMetricSnapshotService } from '../services/metric-snapshot.service';
import { createRushesService } from '../services/rushes.service';
import { createSocialNetworkSettingsService } from '../services/social-network-settings.service';
import { createUserService } from '../services/user.service';
import { getServerSupabase, type AppSupabaseClient } from './supabase';

export function createServerServices(supabase: AppSupabaseClient) {
  const userRepository = createUserRepository(supabase);
  const contentItemRepository = createContentItemRepository(supabase);
  const publicationSlotRepository = createPublicationSlotRepository(supabase);
  const shootSessionRepository = createShootSessionRepository(supabase);
  const gearItemRepository = createGearItemRepository(supabase);
  const goalRepository = createGoalRepository(supabase);
  const metricSnapshotRepository = createMetricSnapshotRepository(supabase);
  const socialNetworkSettingsRepository = createSocialNetworkSettingsRepository(supabase);

  const healthService = createHealthService({ supabase });
  const authService = createAuthService({ supabase, userRepository });
  const userService = createUserService({ userRepository });
  const editorialService = createEditorialService({
    contentItemRepository,
    userRepository,
  });
  const calendarService = createCalendarService({
    publicationSlotRepository,
    contentItemRepository,
  });
  const rushesService = createRushesService({
    shootSessionRepository,
    contentItemRepository,
    gearItemRepository,
  });
  const gearService = createGearService({
    gearItemRepository,
    userRepository,
  });
  const socialNetworkSettingsService = createSocialNetworkSettingsService({
    socialNetworkSettingsRepository,
  });
  const goalsService = createGoalsService({
    goalRepository,
    metricSnapshotRepository,
    publicationSlotRepository,
    socialNetworkSettingsRepository,
  });
  const metricSnapshotService = createMetricSnapshotService({
    metricSnapshotRepository,
    socialNetworkSettingsRepository,
  });
  const cockpitService = createCockpitService({
    contentItemRepository,
    publicationSlotRepository,
    shootSessionRepository,
    metricSnapshotRepository,
    goalsService,
    socialNetworkSettingsService,
  });

  return {
    userRepository,
    healthService,
    authService,
    userService,
    editorialService,
    calendarService,
    rushesService,
    gearService,
    goalsService,
    metricSnapshotService,
    socialNetworkSettingsService,
    cockpitService,
  };
}

export type ServerServices = ReturnType<typeof createServerServices>;

/**
 * Returns request-scoped repositories & services bound to the current request's Supabase SSR client.
 */
export function useServerServices(event: H3Event): ServerServices {
  if (event.context.services) {
    return event.context.services;
  }

  const supabase = getServerSupabase(event);
  const services = createServerServices(supabase);
  event.context.services = services;
  return services;
}
