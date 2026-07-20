export type Status = "select" | "hold" | "hide";

export type Product = {
  id: string;
  name: string;
  brand: string;
  series: string;
  autoSeries?: string;
  seriesOverridden?: boolean;
  description: string;
  buyPrice: number | null;
  shipping: number | null;
  costTotal: number | null;
  sellPrice: number | null;
  profit: number | null;
  margin: number | null;
};

export type ProductDecision = {
  productId: string;
  status: Status;
  reason?: string;
};

export type Submission = {
  email: string;
  sellerName: string;
  updatedAt: string;
  decisions: ProductDecision[];
};

export type FilterTab = "all" | "unset" | Status;
