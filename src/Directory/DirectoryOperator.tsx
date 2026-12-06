import type { DirectoryItem } from "./Services/Directory.adapter";
import DirectoryList from "./DirectoryList";

interface DirectoryOperatorProps {
  items: DirectoryItem[];
  providerId: string | null;
  dismissed: Set<string>;
  onChanged: () => Promise<void>;
}

export default function DirectoryOperator({
  items,
  providerId,
  dismissed,
  onChanged,
}: DirectoryOperatorProps) {
  return (
    <DirectoryList
      kind="operator"
      items={items}
      providerId={providerId}
      providerOperators={items}
      dismissed={dismissed}
      onChanged={onChanged}
    />
  );
}