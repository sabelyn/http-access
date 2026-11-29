import tls from "node:tls";

export function trustSystemCertificates(): void {
  const certificates = new Set([
    ...tls.getCACertificates("default"),
    ...tls.getCACertificates("system"),
  ]);
  tls.setDefaultCACertificates([...certificates]);
}
