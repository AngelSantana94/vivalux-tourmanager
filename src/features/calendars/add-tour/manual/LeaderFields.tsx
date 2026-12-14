import { UserRound } from "lucide-react";
import SearchField from "./SearchField";
import type { AddTourForm } from "./useAddTourForm";

export default function LeaderFields({ state }: { state: AddTourForm }) {
  const { form, setForm, leaderOptions, selectLeader } = state;

  return (
    <>
      {/* TOUR LEADER */}
      <div className="lg:col-span-2">
        <SearchField
          label="Tour Leader"
          icon={<UserRound size={14} />}
          value={form.tour_leader_name}
          placeholder="Buscar o crear tour leader"
          suggestions={leaderOptions}
          onChange={(value) =>
            setForm((current) => ({
              ...current,
              tour_leader_name: value,
              tour_leader_id: null,
              tour_leader_phone: "",
            }))
          }
          onSelect={selectLeader}
          onCreate={() => {
            setForm((current) => ({
              ...current,
              tour_leader_id: null,
            }));
          }}
        />

        <div className="mt-2">
          <input
            type="text"
            value={form.tour_leader_phone}
            onChange={(e) =>
              setForm((current) => ({
                ...current,
                tour_leader_phone: e.target.value,
              }))
            }
            placeholder="Teléfono"
            className="input input-bordered w-full min-h-11 rounded-xl bg-base-100"
          />
        </div>
      </div>
    </>
  );
}
