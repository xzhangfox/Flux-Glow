// fluxAuth.ts (shared, kept in sync) can email reset codes through nodemailer;
// Glow has no reset route (accounts reset their password in the other Flux
// apps), so the package isn't installed here.
declare module 'nodemailer'
