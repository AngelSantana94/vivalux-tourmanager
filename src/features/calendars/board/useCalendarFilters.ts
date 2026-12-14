import { useMemo, useState } from "react";
import { OFFICIAL_CITIES_FROM, type CalendarEvent } from "../../../shared/domain/tours";

// Filtros de la cabecera (ciudad, proveedor, operador): las listas de opciones
// salen de los propios eventos y `filteredEvents` es lo que pintan las vistas.
export function useCalendarFilters(events: CalendarEvent[]) {
  const [selectedCity, setSelectedCity] = useState("");
  const [selectedProvider, setSelectedProvider] = useState("");
  const [selectedOperator, setSelectedOperator] = useState("");

  const cities = useMemo(() => {
    return [
      ...new Set(
        events
          .filter((e) => e.date >= OFFICIAL_CITIES_FROM)
          .map((e) => e.meta?.city)
          .filter((city): city is string => Boolean(city)),
      ),
    ].sort((a, b) => a.localeCompare(b));
  }, [events]);

  const providers = useMemo(() => {
    return [
      ...new Set(
        events
          .map((e) => e.meta?.providerName)
          .filter((provider): provider is string => Boolean(provider)),
      ),
    ].sort((a, b) => a.localeCompare(b));
  }, [events]);

  const operators = useMemo(() => {
    return [
      ...new Set(
        events
          .map((e) => e.meta?.operatorName)
          .filter((operator): operator is string => Boolean(operator)),
      ),
    ].sort((a, b) => a.localeCompare(b));
  }, [events]);

  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      const matchesCity = !selectedCity || event.meta?.city === selectedCity;

      const matchesProvider =
        !selectedProvider || event.meta?.providerName === selectedProvider;

      const matchesOperator =
        !selectedOperator || event.meta?.operatorName === selectedOperator;

      return matchesCity && matchesProvider && matchesOperator;
    });
  }, [events, selectedCity, selectedProvider, selectedOperator]);

  return {
    cities,
    providers,
    operators,
    filteredEvents,
    selectedCity,
    setSelectedCity,
    selectedProvider,
    setSelectedProvider,
    selectedOperator,
    setSelectedOperator,
  };
}
