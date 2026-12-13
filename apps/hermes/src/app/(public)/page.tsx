import { GuestButton } from '@/features/guest';

const HomePage = () => (
  <section className="space-y-6 py-16 text-center">
    <h1 className="text-4xl font-semibold tracking-tight">Describe a tool. Get a working one.</h1>
    <p className="text-muted-foreground">
      Calculators, planners and checklists from a single sentence. No account needed to start.
    </p>
    <div className="flex justify-center">
      <GuestButton />
    </div>
  </section>
);

export default HomePage;
