"use client";

import { useFarm } from "@/components/useFarm";
import { Skeleton } from "@/components/ui/Skeleton";
import { DailyChallengesCard } from "@/components/farm/DailyChallengesCard";
import { MilestoneTrackCard } from "@/components/farm/MilestoneTrackCard";
import type { MilestoneView } from "@/lib/farm/types";

const TRACK_ORDER = [
  "harvester",
  "rancher",
  "artisan",
  "rising_star",
  "land_baron",
  "well_master",
  "menagerie",
  "lucky_golden",
];

function groupByTrack(milestones: MilestoneView[]): MilestoneView[][] {
  const byTrack = new Map<string, MilestoneView[]>();
  for (const milestone of milestones) {
    const list = byTrack.get(milestone.track) ?? [];
    list.push(milestone);
    byTrack.set(milestone.track, list);
  }
  return TRACK_ORDER.map((track) => byTrack.get(track)).filter((list): list is MilestoneView[] => !!list?.length);
}

export default function ChallengesPage() {
  const { data, isLoading, reload } = useFarm();

  if (isLoading || !data) {
    return (
      <div className="space-y-4 p-5">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const tracks = groupByTrack(data.milestones);

  return (
    <div className="space-y-4 p-5">
      <h1 className="text-lg font-bold">🎯 Challenges</h1>

      <DailyChallengesCard challenges={data.dailyChallenges} onChanged={() => void reload()} />

      <div className="space-y-2">
        <h2 className="text-sm font-bold">🏅 Milestones</h2>
        <div className="space-y-3">
          {tracks.map((tiers) => (
            <MilestoneTrackCard key={tiers[0].track} tiers={tiers} onChanged={() => void reload()} />
          ))}
        </div>
      </div>
    </div>
  );
}
