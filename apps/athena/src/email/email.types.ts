export type Email = {
  to: string[];
  subject: string;
  html: string;
};

export interface EmailProvider {
  readonly name: string;
  readonly isConfigured: boolean;
  send(email: Email): Promise<void>;
}
