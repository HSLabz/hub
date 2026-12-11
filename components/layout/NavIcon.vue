<script setup lang="ts">
import type { Component } from 'vue';
import {
  CalendarDays,
  Clapperboard,
  LayoutDashboard,
  Package,
  Target,
  Video,
} from 'lucide-vue-next';
import type { NavIconKey } from '~/utils/navigation';

interface Props {
  name: NavIconKey;
  className?: string;
}

const props = withDefaults(defineProps<Props>(), {
  className: 'w-5 h-5',
});

const iconMap: Record<NavIconKey, Component> = {
  dashboard: LayoutDashboard,
  editorial: Clapperboard,
  calendar: CalendarDays,
  rushes: Video,
  gear: Package,
  goals: Target,
};
</script>

<template>
  <component :is="iconMap[props.name]" :class="props.className" aria-hidden="true" />
</template>
