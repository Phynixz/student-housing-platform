import StudentSiteFooter from "@/components/layout/StudentSiteFooter";

interface SiteFooterProps {
  variant?: "default" | "landing";
}

export default function SiteFooter({ variant = "default" }: SiteFooterProps) {
  return <StudentSiteFooter variant={variant} />;
}
