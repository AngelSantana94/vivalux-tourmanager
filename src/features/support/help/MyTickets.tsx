import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import {
  fetchMyTickets,
  signedPhotoUrls,
  type SupportTicket,
} from "../services/support.adapter";
import { STATUS_STYLE } from "../ticketStyles";
import { formatShortDate } from "../formatDate";

// "Mis tickets": lo que la guía ha enviado a coordinación y sus respuestas.
export default function MyTickets() {
  const { t, i18n } = useTranslation("support");
  const [list, setList] = useState<SupportTicket[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    fetchMyTickets()
      .then(setList)
      .catch(() => setList([]));
  }, []);

  useEffect(() => {
    const tk = list?.find((x) => x.id === openId);
    if (tk?.photos.length)
      signedPhotoUrls(tk.photos)
        .then((u) => setUrls((p) => ({ ...p, ...u })))
        .catch(() => {});
  }, [openId, list]);

  if (!list)
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="animate-spin opacity-40" />
      </div>
    );
  if (!list.length)
    return (
      <div className="flex-1 flex items-center justify-center text-sm opacity-50 p-6 text-center">
        {t("help.my.empty")}
      </div>
    );

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-2">
      {list.map((tk) => {
        const isOpen = openId === tk.id;
        return (
          <div
            key={tk.id}
            className="rounded-2xl border border-base-content/10 overflow-hidden"
          >
            <button
              onClick={() => setOpenId(isOpen ? null : tk.id)}
              className="w-full text-left p-3 flex flex-col gap-1.5"
            >
              <div className="flex items-center gap-2">
                <span className="text-[11px] opacity-50">#{tk.number}</span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS_STYLE[tk.status]}`}
                >
                  {t(`status.${tk.status}`)}
                </span>
                <span className="text-[10px] opacity-50 ml-auto">
                  {formatShortDate(tk.created_at, i18n.language)}
                </span>
              </div>
              <span className="text-sm font-semibold leading-snug">
                {tk.subject}
              </span>
              <span className="text-[11px] opacity-50">
                {t(`kind.${tk.kind}`)} · {t(`category.${tk.category}`)}
              </span>
            </button>
            {isOpen && (
              <div className="px-3 pb-3 flex flex-col gap-2 text-sm">
                <p className="whitespace-pre-wrap opacity-80">
                  {tk.description}
                </p>
                {tk.photos.length > 0 && (
                  <div className="flex gap-2 flex-wrap">
                    {tk.photos.map((p) =>
                      urls[p] ? (
                        <a
                          key={p}
                          href={urls[p]}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <img
                            src={urls[p]}
                            alt=""
                            className="w-16 h-16 rounded-xl object-cover"
                          />
                        </a>
                      ) : (
                        <div
                          key={p}
                          className="w-16 h-16 rounded-xl bg-base-200"
                        />
                      ),
                    )}
                  </div>
                )}
                {tk.admin_reply && (
                  <div className="rounded-xl bg-teal-500/10 border border-teal-500/20 p-2.5">
                    <div className="text-[10px] font-bold text-teal-700 mb-0.5">
                      {t("help.my.coordReply")}
                    </div>
                    <p className="whitespace-pre-wrap">{tk.admin_reply}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
