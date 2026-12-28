import filings from "@/filings.json";
import retail from "@/fixtures/retail.json";
import sensors from "@/fixtures/sensors.json";
import workforce from "@/fixtures/workforce.json";
import commerce from "@/fixtures/commerce.json";
import logistics from "@/fixtures/logistics.json";
import energy from "@/fixtures/energy.json";
export const demos: {
  id: string;
  label: string;
  description: string;
  data: unknown;
}[] = [
  {
    id: "filings",
    label: "Company filings",
    description:
      "Mixed financial units, revisions, duplicates, and missing years",
    data: filings,
  },
  {
    id: "retail",
    label: "Retail performance",
    description:
      "Nested transactions · currencies, case variants, and numeric text",
    data: retail,
  },
  {
    id: "sensors",
    label: "Sensor telemetry",
    description:
      "Time series · mixed °F/°C units, outliers, and invalid timestamps",
    data: sensors,
  },
  {
    id: "workforce",
    label: "Workforce analytics",
    description:
      "People records · salaries, nested locations, and identity conflicts",
    data: workforce,
  },
  {
    id: "commerce",
    label: "Commerce orders",
    description: "Root array · nested baskets, returns, and duplicate orders",
    data: commerce,
  },
  {
    id: "logistics",
    label: "Logistics operations",
    description:
      "Keyed records · mixed time units and anomalous delivery durations",
    data: logistics,
  },
  {
    id: "energy",
    label: "Energy consumption",
    description:
      "Column arrays · mixed energy units, missing cells, and unequal lengths",
    data: energy,
  },
];
