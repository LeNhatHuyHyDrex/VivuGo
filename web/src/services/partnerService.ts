import instance from "../utils/AxiosCustomize";

export interface PartnerApplication {
  id: string;
  businessName: string;
  businessType: string | null;
  legalName: string | null;
  taxCode: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  city: string | null;
  address: string | null;
  website: string | null;
  applicationNote: string | null;
  status: "PENDING" | "ACTIVE" | "REJECTED" | "SUSPENDED";
  submittedAt: string | null;
  decisionReason: string | null;
  decidedAt: string | null;
}

export const fetchMyApplication = async (): Promise<PartnerApplication | null> =>
  (await instance.get<{ data: PartnerApplication | null }>("/me/partner-application")).data.data;

export const submitApplication = async (input: Record<string, string>): Promise<PartnerApplication> =>
  (await instance.post<{ data: PartnerApplication }>("/me/partner-application", input)).data.data;
