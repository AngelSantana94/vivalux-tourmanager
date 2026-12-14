import { useEffect, useState } from "react";
import { fetchGuideMonthStats, type GuideMonthStats } from "../../metrics";

export function useGuideMonthStats(
  guideId: string,
  year: number,
  month: number,
) {
  const [stats, setStats] = useState<GuideMonthStats | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStats(null);
    fetchGuideMonthStats(guideId, year, month)
      .then((s) => {
        if (!cancelled) setStats(s);
      })
      .catch(() => {
        if (!cancelled) setStats({ total: 0, asLead: 0, asBackup: 0 });
      });
    return () => {
      cancelled = true;
    };
  }, [guideId, year, month]);

  return stats;
}
