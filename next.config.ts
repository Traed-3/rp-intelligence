import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Form saves that carry a photo: the default is 1 MB a request, and a phone photo the browser could not shrink is
  // bigger than that ("Unexpected end of form", 12/9/26). Vercel itself stops a request at 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: '4mb' } },
  async redirects() {
    // Quotes and invoices moved from the Construction module to the shared Billing module.
    return [
      // Maintenance & Fleet: Oil Changes / Brakes / Tires became one "Service Due" list (11/25/26).
      { source: '/maintenance/oil-changes', destination: '/maintenance/service-due', permanent: true },
      { source: '/maintenance/brakes', destination: '/maintenance/service-due', permanent: true },
      { source: '/maintenance/tires', destination: '/maintenance/service-due', permanent: true },
      // Concrete and vac truck lookups became one page with a type picker (Trae, 12/11/26). A typed ?q= rides along.
      { source: '/construction/concrete', destination: '/construction/vendors/lookup?type=concrete', permanent: false },
      { source: '/construction/vendors/concrete', destination: '/construction/vendors/lookup?type=concrete', permanent: false },
      { source: '/construction/vendors/vac-trucks', destination: '/construction/vendors/lookup?type=vac-truck', permanent: false },
      { source: '/construction/vendors/disposal', destination: '/construction/vendors/lookup?type=disposal', permanent: false },
      { source: '/construction/quotes', destination: '/billing/quotes', permanent: true },
      { source: '/construction/quotes/:path*', destination: '/billing/quotes/:path*', permanent: true },
      { source: '/construction/invoices', destination: '/billing/invoices', permanent: true },
      { source: '/construction/invoices/:path*', destination: '/billing/invoices/:path*', permanent: true },
      { source: '/api/construction/invoices/:id/pdf', destination: '/api/billing/invoices/:id/pdf', permanent: true },
      { source: '/api/construction/quotes/:id/pdf', destination: '/api/billing/quotes/:id/pdf', permanent: true },
    ]
  },
};

export default nextConfig;
