<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue';
import { CalendarDays, ChevronDown, ChevronUp, Plus } from 'lucide-vue-next';
import type { PublicationSlot, PublicationSlotStatus } from '#shared/types/calendar';
import { WEEKDAY_SHORT_LABELS, type CalendarDayCell } from '~/utils/calendar';

interface Props {
  viewMode: 'week' | 'month';
  days: readonly CalendarDayCell[];
  slotsByDate: Record<string, PublicationSlot[]>;
  updatingIds: readonly string[];
}

const props = defineProps<Props>();

interface Emits {
  (e: 'open-slot', slotItem: PublicationSlot): void;
  (e: 'quick-status', payload: { id: string; status: PublicationSlotStatus }): void;
  (e: 'create-on-date', dateKey: string): void;
}

const emit = defineEmits<Emits>();

const focusedWeekDateKey = ref<string | null>(null);
const selectedMonthDateKey = ref<string | null>(null);
const showMiniMonth = ref<boolean>(true);
const showAllMonthDays = ref<boolean>(false);

const weekDayElements = new Map<string, HTMLElement>();
const monthDayElements = new Map<string, HTMLElement>();

function setWeekDayRef(dateKey: string, el: Element | ComponentPublicInstance | null): void {
  if (el instanceof HTMLElement) {
    weekDayElements.set(dateKey, el);
  } else {
    weekDayElements.delete(dateKey);
  }
}

function setMonthDayRef(dateKey: string, el: Element | ComponentPublicInstance | null): void {
  if (el instanceof HTMLElement) {
    monthDayElements.set(dateKey, el);
  } else {
    monthDayElements.delete(dateKey);
  }
}

function getSlotsForDay(dateKey: string): PublicationSlot[] {
  return props.slotsByDate[dateKey] ?? [];
}

function isUpdating(id: string): boolean {
  return props.updatingIds.includes(id);
}

function isWeekDayExpanded(day: CalendarDayCell): boolean {
  return (
    getSlotsForDay(day.dateKey).length > 0 ||
    day.isToday ||
    focusedWeekDateKey.value === day.dateKey
  );
}

async function handleSelectWeekPill(dateKey: string): Promise<void> {
  focusedWeekDateKey.value = dateKey;
  await nextTick();
  const target = weekDayElements.get(dateKey);
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

async function handleSelectMiniMonthDay(day: CalendarDayCell): Promise<void> {
  selectedMonthDateKey.value = day.dateKey;
  await nextTick();
  const target = monthDayElements.get(day.dateKey);
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

const mobileMonthAgendaDays = computed<CalendarDayCell[]>(() => {
  if (showAllMonthDays.value) {
    return props.days.filter((d) => d.isCurrentMonth);
  }
  return props.days.filter(
    (d) =>
      d.dateKey === selectedMonthDateKey.value ||
      (d.isCurrentMonth && (getSlotsForDay(d.dateKey).length > 0 || d.isToday)),
  );
});

const hiddenEmptyMonthDaysCount = computed<number>(() => {
  const totalCurrentMonth = props.days.filter((d) => d.isCurrentMonth).length;
  const shownCurrentMonth = mobileMonthAgendaDays.value.filter((d) => d.isCurrentMonth).length;
  return Math.max(0, totalCurrentMonth - shownCurrentMonth);
});

watch(
  () => props.days,
  () => {
    focusedWeekDateKey.value = null;
    selectedMonthDateKey.value = null;
    showAllMonthDays.value = false;
  },
);
</script>

<template>
  <div v-if="viewMode === 'week'" class="space-y-3 min-w-0">
    <!-- Mobile Week Quick-Jump 7-Day Bar + Collapsible Agenda -->
    <div class="md:hidden space-y-2.5 min-w-0">
      <div
        role="tablist"
        aria-label="Jours de la semaine"
        class="grid grid-cols-7 gap-1 p-1.5 rounded-xl border border-border bg-surface"
      >
        <button
          v-for="day in days"
          :key="`pill-${day.dateKey}`"
          type="button"
          role="tab"
          :aria-selected="focusedWeekDateKey === day.dateKey || (focusedWeekDateKey === null && day.isToday)"
          :aria-label="day.fullLabel"
          :class="[
            'flex flex-col items-center justify-center gap-0.5 min-h-[52px] rounded-lg px-1 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            day.isToday
              ? 'bg-primary text-white'
              : focusedWeekDateKey === day.dateKey
                ? 'bg-primary/15 text-primary border border-primary/40'
                : 'text-text-primary hover:bg-surface-elevated',
          ]"
          @click="handleSelectWeekPill(day.dateKey)"
        >
          <span
            :class="[
              'text-[10px] font-semibold uppercase leading-none',
              day.isToday ? 'text-white/90' : 'text-text-muted',
            ]"
          >
            {{ day.weekdayShort.charAt(0) }}
          </span>
          <span class="text-xs font-mono-num font-bold leading-tight">
            {{ day.dayNumber }}
          </span>
          <span
            :class="[
              'w-1.5 h-1.5 rounded-full',
              getSlotsForDay(day.dateKey).length > 0
                ? day.isToday
                  ? 'bg-white'
                  : 'bg-primary'
                : 'bg-transparent',
            ]"
            aria-hidden="true"
          />
        </button>
      </div>

      <div class="space-y-2 min-w-0">
        <section
          v-for="day in days"
          :key="`mobile-week-${day.dateKey}`"
          :ref="(el) => setWeekDayRef(day.dateKey, el)"
          :aria-label="day.fullLabel"
          :class="[
            'scroll-mt-20 min-w-0 overflow-hidden rounded-xl border transition-colors',
            day.isToday
              ? 'border-primary/60 bg-primary/5'
              : focusedWeekDateKey === day.dateKey
                ? 'border-primary/45 bg-surface'
                : 'border-border bg-surface',
          ]"
        >
          <template v-if="isWeekDayExpanded(day)">
            <header
              :class="[
                'flex items-center justify-between gap-2 px-3 py-2.5 border-b',
                day.isToday ? 'border-primary/30 bg-primary/10' : 'border-border bg-surface-elevated',
              ]"
            >
              <div class="flex items-center gap-2 min-w-0">
                <span
                  :class="[
                    'inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-mono-num font-bold shrink-0',
                    day.isToday
                      ? 'bg-primary text-white'
                      : 'bg-surface text-text-primary border border-border',
                  ]"
                >
                  {{ day.dayNumber }}
                </span>
                <span class="text-xs font-semibold text-text-primary capitalize truncate">
                  {{ day.fullLabel }}
                </span>
              </div>

              <button
                type="button"
                :aria-label="`Planifier un créneau le ${day.fullLabel}`"
                class="inline-flex items-center justify-center w-10 h-10 rounded-lg text-text-muted hover:text-primary hover:bg-surface transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                @click="emit('create-on-date', day.dateKey)"
              >
                <Plus class="w-4 h-4" aria-hidden="true" />
              </button>
            </header>

            <div class="p-2.5 space-y-2 min-w-0">
              <CalendarSlotChip
                v-for="slotItem in getSlotsForDay(day.dateKey)"
                :key="slotItem.id"
                :slot-item="slotItem"
                :updating="isUpdating(slotItem.id)"
                @open="emit('open-slot', $event)"
                @quick-status="emit('quick-status', $event)"
              />

              <p
                v-if="getSlotsForDay(day.dateKey).length === 0"
                class="text-xs text-text-muted text-center py-3 px-2"
              >
                Aucun créneau planifié
              </p>
            </div>
          </template>

          <div
            v-else
            class="min-h-0 flex items-center justify-between gap-2 px-3 py-2"
          >
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-xs font-medium uppercase text-text-muted shrink-0">
                {{ day.weekdayShort }}
              </span>
              <span class="text-xs font-mono-num font-semibold text-text-primary shrink-0">
                {{ day.dayNumber }} {{ day.monthShort }}
              </span>
              <span class="text-[11px] text-text-muted/75 truncate">
                · Aucun créneau
              </span>
            </div>

            <button
              type="button"
              :aria-label="`Planifier un créneau le ${day.fullLabel}`"
              class="inline-flex items-center justify-center w-10 h-10 rounded-lg text-text-muted hover:text-primary hover:bg-surface-elevated transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              @click="emit('create-on-date', day.dateKey)"
            >
              <Plus class="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    </div>

    <!-- Desktop / Tablet Week Grid -->
    <div class="hidden md:grid md:grid-cols-2 lg:grid-cols-7 gap-3 min-w-0">
      <section
        v-for="day in days"
        :key="day.dateKey"
        :aria-label="day.fullLabel"
        :class="[
          'flex flex-col min-w-0 overflow-hidden rounded-xl border min-h-[220px] lg:min-h-[280px] transition-colors',
          day.isToday
            ? 'border-primary/60 bg-primary/5'
            : 'border-border bg-surface-elevated/40',
        ]"
      >
        <header
          :class="[
            'flex items-center justify-between gap-2 px-3 py-2.5 rounded-t-xl border-b min-w-0',
            day.isToday ? 'border-primary/30 bg-primary/10' : 'border-border bg-surface-elevated',
          ]"
        >
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-xs font-medium uppercase tracking-wide text-text-muted truncate">
              {{ day.weekdayShort }}
            </span>
            <span
              :class="[
                'inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-mono-num font-bold shrink-0',
                day.isToday
                  ? 'bg-primary text-white'
                  : 'bg-surface text-text-primary border border-border',
              ]"
            >
              {{ day.dayNumber }}
            </span>
          </div>

          <button
            type="button"
            :aria-label="`Planifier un créneau le ${day.fullLabel}`"
            class="inline-flex items-center justify-center w-8 h-8 rounded-lg text-text-muted hover:text-primary hover:bg-surface transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            @click="emit('create-on-date', day.dateKey)"
          >
            <Plus class="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div class="flex-1 p-2 space-y-2 min-w-0">
          <CalendarSlotChip
            v-for="slotItem in getSlotsForDay(day.dateKey)"
            :key="slotItem.id"
            :slot-item="slotItem"
            :updating="isUpdating(slotItem.id)"
            compact
            @open="emit('open-slot', $event)"
            @quick-status="emit('quick-status', $event)"
          />

          <p
            v-if="getSlotsForDay(day.dateKey).length === 0"
            class="text-[11px] text-text-muted/70 text-center py-6 px-2"
          >
            Aucun créneau
          </p>
        </div>
      </section>
    </div>
  </div>

  <div v-else class="space-y-3 min-w-0">
    <!-- Desktop Month Grid -->
    <div class="hidden md:block rounded-xl border border-border bg-surface overflow-hidden min-w-0">
      <div class="grid grid-cols-7 border-b border-border bg-surface-elevated min-w-0">
        <div
          v-for="weekday in WEEKDAY_SHORT_LABELS"
          :key="weekday"
          class="px-3 py-2.5 text-xs font-semibold uppercase tracking-wider text-text-muted text-center border-r last:border-r-0 border-border min-w-0"
        >
          {{ weekday }}
        </div>
      </div>

      <div class="grid grid-cols-7 min-w-0">
        <section
          v-for="day in days"
          :key="day.dateKey"
          :aria-label="day.fullLabel"
          :class="[
            'min-w-0 overflow-hidden min-h-[132px] p-2 border-b border-r border-border flex flex-col gap-1.5',
            day.isToday
              ? 'bg-primary/5'
              : day.isCurrentMonth
                ? 'bg-surface'
                : 'bg-surface-elevated/35 opacity-70',
          ]"
        >
          <div class="flex items-center justify-between gap-1 min-w-0">
            <span
              :class="[
                'inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-mono-num font-semibold shrink-0',
                day.isToday
                  ? 'bg-primary text-white'
                  : day.isCurrentMonth
                    ? 'text-text-primary'
                    : 'text-text-muted',
              ]"
            >
              {{ day.dayNumber }}
            </span>

            <button
              type="button"
              :aria-label="`Planifier un créneau le ${day.fullLabel}`"
              class="inline-flex items-center justify-center w-7 h-7 rounded-md text-text-muted hover:text-primary hover:bg-surface-elevated transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              @click="emit('create-on-date', day.dateKey)"
            >
              <Plus class="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div class="space-y-1.5 min-w-0">
            <CalendarSlotChip
              v-for="slotItem in getSlotsForDay(day.dateKey)"
              :key="slotItem.id"
              :slot-item="slotItem"
              :updating="isUpdating(slotItem.id)"
              compact
              @open="emit('open-slot', $event)"
              @quick-status="emit('quick-status', $event)"
            />
          </div>
        </section>
      </div>
    </div>

    <!-- Mobile Month Mini-Calendar + Active Agenda -->
    <div class="md:hidden space-y-3 min-w-0">
      <section
        aria-label="Mini-calendrier du mois"
        class="rounded-xl border border-border bg-surface overflow-hidden min-w-0"
      >
        <button
          type="button"
          :aria-expanded="showMiniMonth ? 'true' : 'false'"
          class="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 min-h-[44px] bg-surface-elevated/60 text-xs font-semibold text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          @click="showMiniMonth = !showMiniMonth"
        >
          <span class="inline-flex items-center gap-2">
            <CalendarDays class="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span>Mini-calendrier</span>
          </span>
          <ChevronUp v-if="showMiniMonth" class="w-4 h-4 text-text-muted" aria-hidden="true" />
          <ChevronDown v-else class="w-4 h-4 text-text-muted" aria-hidden="true" />
        </button>

        <div v-if="showMiniMonth" class="p-2.5 border-t border-border space-y-1.5">
          <div class="grid grid-cols-7 gap-1">
            <span
              v-for="weekday in WEEKDAY_SHORT_LABELS"
              :key="`mini-head-${weekday}`"
              class="text-[10px] font-semibold uppercase text-text-muted text-center py-1"
            >
              {{ weekday.charAt(0) }}
            </span>
          </div>

          <div class="grid grid-cols-7 gap-1">
            <button
              v-for="day in days"
              :key="`mini-day-${day.dateKey}`"
              type="button"
              :aria-label="day.fullLabel"
              :aria-pressed="selectedMonthDateKey === day.dateKey"
              :class="[
                'flex flex-col items-center justify-center gap-0.5 min-h-[40px] rounded-lg text-xs font-mono-num transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                day.isToday
                  ? 'bg-primary text-white font-bold'
                  : selectedMonthDateKey === day.dateKey
                    ? 'bg-primary/15 text-primary border border-primary/40 font-semibold'
                    : day.isCurrentMonth
                      ? 'text-text-primary hover:bg-surface-elevated'
                      : 'text-text-muted/40 hover:bg-surface-elevated/50',
              ]"
              @click="handleSelectMiniMonthDay(day)"
            >
              <span class="leading-none">{{ Number(day.dayNumber) }}</span>
              <span
                :class="[
                  'w-1.5 h-1.5 rounded-full',
                  getSlotsForDay(day.dateKey).length > 0
                    ? day.isToday
                      ? 'bg-white'
                      : 'bg-primary'
                    : 'bg-transparent',
                ]"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </section>

      <div class="space-y-2.5 min-w-0">
        <section
          v-for="day in mobileMonthAgendaDays"
          :key="`mobile-month-${day.dateKey}`"
          :ref="(el) => setMonthDayRef(day.dateKey, el)"
          :aria-label="day.fullLabel"
          :class="[
            'scroll-mt-20 min-w-0 overflow-hidden rounded-xl border p-3 space-y-2.5',
            day.isToday
              ? 'border-primary/60 bg-primary/5'
              : selectedMonthDateKey === day.dateKey
                ? 'border-primary/45 bg-surface'
                : 'border-border bg-surface',
          ]"
        >
          <div class="flex items-center justify-between gap-2 min-w-0">
            <div class="flex items-center gap-2 min-w-0">
              <span
                :class="[
                  'inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-mono-num font-bold shrink-0',
                  day.isToday
                    ? 'bg-primary text-white'
                    : 'bg-surface-elevated text-text-primary border border-border',
                ]"
              >
                {{ day.dayNumber }}
              </span>
              <span class="text-sm font-medium text-text-primary capitalize truncate">
                {{ day.fullLabel }}
              </span>
            </div>

            <button
              type="button"
              :aria-label="`Planifier un créneau le ${day.fullLabel}`"
              class="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-border bg-surface-elevated text-text-muted hover:text-primary transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              @click="emit('create-on-date', day.dateKey)"
            >
              <Plus class="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div v-if="getSlotsForDay(day.dateKey).length > 0" class="space-y-2 min-w-0">
            <CalendarSlotChip
              v-for="slotItem in getSlotsForDay(day.dateKey)"
              :key="slotItem.id"
              :slot-item="slotItem"
              :updating="isUpdating(slotItem.id)"
              @open="emit('open-slot', $event)"
              @quick-status="emit('quick-status', $event)"
            />
          </div>

          <p
            v-else
            class="text-xs text-text-muted px-2 py-2 rounded-lg bg-surface-elevated/60 border border-border/70 text-center"
          >
            Aucun créneau ce jour
          </p>
        </section>

        <button
          v-if="hiddenEmptyMonthDaysCount > 0 || showAllMonthDays"
          type="button"
          class="w-full min-h-[40px] px-3 py-2 rounded-xl border border-border bg-surface-elevated text-xs font-medium text-text-primary hover:border-text-muted/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          @click="showAllMonthDays = !showAllMonthDays"
        >
          {{
            showAllMonthDays
              ? 'Masquer les jours vides'
              : `Afficher tous les jours (+${hiddenEmptyMonthDaysCount} vides)`
          }}
        </button>
      </div>
    </div>
  </div>
</template>
