import { useCountUp } from "../hooks/useCountUp";

export default function AnimatedNumber({
  value,
  duration,
  delay,
}: {
  value: number;
  duration?: number;
  delay?: number;
}) {
  const n = useCountUp(value, duration, delay);
  return <>{n}</>;
}
