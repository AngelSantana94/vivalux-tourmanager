import type { DirectoryItem } from "./Services/Directory.adapter";
import DirectoryList from "./DirectoryList";

interface DirectoryTourLeaderProps {
  items: DirectoryItem[];
  providerId: string | null;
  /** Operadores del proveedor: de ellos se cuelga un guía correo nuevo. */
  providerOperators: DirectoryItem[];
  dismissed: Set<string>;
  onChanged: () => Promise<void>;
}

export default function DirectoryTourLeader({
  items,
  providerId,
  providerOperators,
  dismissed,
  onChanged,
}: DirectoryTourLeaderProps) {
  return (
    <DirectoryList
      kind="leader"
      items={items}
      providerId={providerId}
      providerOperators={providerOperators}
      dismissed={dismissed}
      onChanged={onChanged}
    />
  );
}