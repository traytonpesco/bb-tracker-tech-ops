-- Component failure log (PRD §8.3, §9). A task can record which physical
-- component failed, so Operations can point at a pattern — "the HDMI board is
-- the point of failure" — with dates and venues attached.
--
-- This is not a repair history or a parts inventory. It is one controlled
-- column on the task that already exists, because the failure is the reason
-- the task is urgent.

alter table public.tasks
  add column component_failure text
    check (component_failure in (
      'smartmaster_board', 'hdmi_board', 'power_supply',
      'cable', 'display', 'seal', 'other'
    ));

comment on column public.tasks.component_failure is
  'The physical component that failed, when the task is a hardware issue. Controlled vocabulary so the pattern is countable; the factory conversation needs a tally, not a paragraph.';
