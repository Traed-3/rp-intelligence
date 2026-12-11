-- On the Clock board: which section a person shows in when it is not the department on their DQF & Certs record
-- (Trae, 12/11/26: "I should show up in office along with kelley and pw and chris H in shop").
alter table public.profiles add column if not exists board_dept text
  check (board_dept in ('construction', 'service', 'maintenance', 'parts', 'office'));
comment on column public.profiles.board_dept is 'On the Clock board section override (lib/clock-board.ts deptOf). Null = the DQF department, else the role.';
