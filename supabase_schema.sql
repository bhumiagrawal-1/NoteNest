-- ============================================================================
-- NoteNest (GLA University Digital Notes Sharing Platform) — Supabase Schema
-- Execute this entire script in the Supabase SQL Editor.
-- Safe to re-run (uses IF NOT EXISTS, ON CONFLICT DO NOTHING, DROP POLICY IF EXISTS).
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------

create table if not exists public.subjects_units (
  id uuid primary key default gen_random_uuid(),
  semester text not null,
  subject_code text not null,
  subject_name text not null,
  units jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (semester, subject_code)
);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subject text not null,
  semester text not null,
  unit text not null,
  description text,
  tags text[] not null default '{}',
  format text not null default 'PDF',
  file_name text not null,
  file_url text,
  storage_path text,
  file_size text,
  page_count int not null default 1,
  extracted_text text,
  status text not null check (status in ('pending', 'approved', 'rejected', 'unpublished')) default 'pending',
  rejection_reason text,
  uploader_name text not null,
  uploader_email text not null,
  downloads_count int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_email text not null,
  note_id uuid not null references public.notes(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_email, note_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.notes(id) on delete cascade,
  note_title text not null,
  reason text not null,
  reporter_email text not null,
  status text not null check (status in ('open', 'resolved', 'dismissed')) default 'open',
  created_at timestamptz not null default now()
);

-- Helpful indexes for browse, contributions, moderation, bookmarks, and reports
create index if not exists idx_notes_status_created on public.notes (status, created_at desc);
create index if not exists idx_notes_uploader_email on public.notes (uploader_email, created_at desc);
create index if not exists idx_bookmarks_user_email on public.bookmarks (user_email);
create index if not exists idx_reports_status_created on public.reports (status, created_at desc);

-- Atomic download counter helper RPC
create or replace function public.increment_note_downloads(note_uuid uuid)
returns void
language sql
security definer
as $$
  update public.notes
  set downloads_count = coalesce(downloads_count, 0) + 1
  where id = note_uuid;
$$;

-- ----------------------------------------------------------------------------
-- 2. Storage Bucket for PDF Files (`notes-pdfs`)
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('notes-pdfs', 'notes-pdfs', true)
on conflict (id) do update set public = true;

-- ----------------------------------------------------------------------------
-- 3. Row-Level Security (RLS) Policies
-- ----------------------------------------------------------------------------

alter table public.subjects_units enable row level security;
alter table public.notes enable row level security;
alter table public.bookmarks enable row level security;
alter table public.reports enable row level security;

drop policy if exists "Allow app read/write on subjects_units" on public.subjects_units;
create policy "Allow app read/write on subjects_units"
  on public.subjects_units
  for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow app read/write on notes" on public.notes;
create policy "Allow app read/write on notes"
  on public.notes
  for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow app read/write on bookmarks" on public.bookmarks;
create policy "Allow app read/write on bookmarks"
  on public.bookmarks
  for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow app read/write on reports" on public.reports;
create policy "Allow app read/write on reports"
  on public.reports
  for all
  to anon, authenticated
  using (true)
  with check (true);

-- Storage RLS policies for public `notes-pdfs` bucket
drop policy if exists "Public read access for notes-pdfs" on storage.objects;
create policy "Public read access for notes-pdfs"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'notes-pdfs');

drop policy if exists "Allow uploads to notes-pdfs" on storage.objects;
create policy "Allow uploads to notes-pdfs"
  on storage.objects
  for insert
  to anon, authenticated
  with check (bucket_id = 'notes-pdfs');

drop policy if exists "Allow updates to notes-pdfs" on storage.objects;
create policy "Allow updates to notes-pdfs"
  on storage.objects
  for update
  to anon, authenticated
  using (bucket_id = 'notes-pdfs')
  with check (bucket_id = 'notes-pdfs');

drop policy if exists "Allow deletes from notes-pdfs" on storage.objects;
create policy "Allow deletes from notes-pdfs"
  on storage.objects
  for delete
  to anon, authenticated
  using (bucket_id = 'notes-pdfs');

-- ----------------------------------------------------------------------------
-- 4. Seed Initial GLA University CSE Curriculum, Notes, Bookmarks & Reports
-- ----------------------------------------------------------------------------

insert into public.subjects_units (semester, subject_code, subject_name, units)
values
  (
    'Semester 1',
    'CS102',
    'Programming in Java',
    '["Unit 1 — Java Fundamentals & Control Flow", "Unit 2 — OOP Principles & Interfaces", "Unit 3 — Packages & Collections", "Unit 4 — Exception Handling"]'::jsonb
  ),
  (
    'Semester 2',
    'CS102',
    'Programming in Java',
    '["Unit 1 — Multithreading & Concurrency"]'::jsonb
  ),
  (
    'Semester 1',
    'MA101',
    'Linear Algebra',
    '["Unit 1 — Systems of Linear Equations", "Unit 2 — Vector Spaces & Linear Independence", "Unit 3 — Eigenvalues & Diagonalization"]'::jsonb
  ),
  (
    'Semester 1',
    'EC104',
    'Digital Electronics',
    '["Unit 1 — Boolean Algebra & K-Maps", "Unit 2 — Combinational Circuits", "Unit 3 — Flip-Flops & Sequential Logic"]'::jsonb
  ),
  (
    'Semester 1',
    'CS108',
    'Foundations of AI',
    '["Unit 2 — Uninformed Search Strategies", "Unit 4 — Informed Search & A*", "Unit 5 — Propositional Logic"]'::jsonb
  ),
  (
    'Semester 3',
    'CS108',
    'Foundations of AI',
    '["Unit 1 — Bayesian Networks"]'::jsonb
  )
on conflict (semester, subject_code) do nothing;

insert into public.notes (
  id, title, subject, semester, unit, description, tags, format,
  file_name, file_url, storage_path, file_size, page_count, extracted_text,
  status, rejection_reason, uploader_name, uploader_email, downloads_count, created_at
)
values
  (
    '11111111-1111-4111-8111-111111111101',
    'Object-Oriented Principles & Interfaces in Java',
    'Programming in Java',
    'Semester 1',
    'Unit 2',
    'Comprehensive Unit 2 lecture notes covering inheritance, method overriding, runtime polymorphism, abstract classes, and interfaces with solved Java code examples.',
    array['java', 'oop', 'interfaces'],
    'PDF',
    'Java_Unit2_OOP_Interfaces.pdf',
    null,
    'seed/cs102/Java_Unit2_OOP_Interfaces.pdf',
    '1.8 MB',
    14,
    '2.1 Inheritance & Method Overriding: Inheritance allows a subclass to acquire properties and methods of a superclass using the extends keyword. Runtime polymorphism is achieved when a superclass reference invokes an overridden method. Abstract Classes vs Interfaces: Use an abstract class when sharing state across related classes and interfaces for multiple inheritance capability contracts.',
    'approved',
    null,
    'Rohan Kulkarni',
    'rohan.kulkarni_cs26@gla.ac.in',
    142,
    now() - interval '1 day'
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Java Polymorphism & Functional Interfaces Lab Sheet',
    'Programming in Java',
    'Semester 1',
    'Unit 2',
    'Solved GLA University Unit 2 practical lab programs demonstrating lambda expressions, Comparator implementations, and interface default conflicts.',
    array['java', 'lambdas', 'lab-sheet'],
    'PDF',
    'Java_Unit2_Polymorphism_Lab.pdf',
    null,
    'seed/cs102/Java_Unit2_Polymorphism_Lab.pdf',
    '920 KB',
    8,
    'Functional Interfaces & Lambda Expressions: A functional interface contains exactly one abstract method (SAM) and can be instantiated via lambda expressions in Java 8+. Resolving Default Method Diamond Conflicts requires explicitly overriding the conflicting method.',
    'approved',
    null,
    'Sneha Verma',
    'sneha.verma_cs26@gla.ac.in',
    68,
    now() - interval '2 days'
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'JVM Architecture, Data Types & Control Flow',
    'Programming in Java',
    'Semester 1',
    'Unit 1',
    'Unit 1 concise handbook covering bytecode execution, JVM memory areas (Heap, Stack, Method Area), type promotion rules, and switch expressions.',
    array['java', 'jvm', 'fundamentals'],
    'PDF',
    'Java_Unit1_JVM_Fundamentals.pdf',
    null,
    'seed/cs102/Java_Unit1_JVM_Fundamentals.pdf',
    '1.1 MB',
    11,
    'JDK, JRE & JVM Execution Pipeline: Java source code is compiled by javac into platform-independent bytecode (.class), loaded via Bootstrap, Extension, and Application ClassLoaders before JIT compilation. Widening conversions happen automatically while narrowing requires explicit casting.',
    'approved',
    null,
    'Bhumi Agrawal',
    'bhumi.agrawal_cs26@gla.ac.in',
    54,
    now() - interval '4 days'
  ),
  (
    '11111111-1111-4111-8111-111111111104',
    'Eigenvalues, Eigenvectors & Diagonalization',
    'Linear Algebra',
    'Semester 1',
    'Unit 3',
    'Step-by-step derivation of characteristic polynomials, algebraic vs geometric multiplicity, Cayley-Hamilton theorem, and orthogonal diagonalization of symmetric matrices.',
    array['linear-algebra', 'eigenvalues', 'diagonalization'],
    'PDF',
    'LinearAlgebra_Unit3_Eigenvalues.pdf',
    null,
    'seed/ma101/LinearAlgebra_Unit3_Eigenvalues.pdf',
    '1.2 MB',
    11,
    'Characteristic Equation det(A - lambda*I) = 0 yields eigenvalues and eigenvectors. A matrix A is diagonalizable (A = P*D*P^-1) if it has n linearly independent eigenvectors. Real symmetric matrices have real eigenvalues and orthogonal eigenvectors.',
    'approved',
    null,
    'Ananya Sharma',
    'ananya.sharma_cs26@gla.ac.in',
    198,
    now() - interval '3 days'
  ),
  (
    '11111111-1111-4111-8111-111111111105',
    'Boolean Algebra & Karnaugh Map Simplification',
    'Digital Electronics',
    'Semester 1',
    'Unit 1',
    'Complete Unit 1 guide to De Morgan''s laws, SOP/POS canonical forms, and 3-variable & 4-variable Karnaugh map minimization with don''t-care conditions and gate diagrams.',
    array['boolean-algebra', 'k-maps', 'logic-gates'],
    'PDF',
    'DigitalElectronics_Unit1_KMaps.pdf',
    null,
    'seed/ec104/DigitalElectronics_Unit1_KMaps.pdf',
    '960 KB',
    9,
    'De Morgan Theorems & Universal Gates (NAND and NOR). Karnaugh Map Grouping Rules: group adjacent 1s in powers of 2 (1, 2, 4, 8) using Gray code ordering, wrapping around edges to identify prime implicants and essential prime implicants.',
    'approved',
    null,
    'Siddharth Nair',
    'siddharth.nair_ec26@gla.ac.in',
    89,
    now() - interval '5 days'
  ),
  (
    '11111111-1111-4111-8111-111111111106',
    'Informed Search, A* & Heuristic Functions',
    'Foundations of AI',
    'Semester 1',
    'Unit 4',
    'Detailed comparison of Greedy Best-First Search and A* Search, admissibility and consistency of heuristics, BFS vs A* trace tables, and worked 8-puzzle walkthroughs.',
    array['ai', 'a-star', 'heuristics'],
    'Slides',
    'FoundationsAI_Unit4_AStar.pdf',
    null,
    'seed/cs108/FoundationsAI_Unit4_AStar.pdf',
    '2.4 MB',
    22,
    'A* Evaluation Function f(n) = g(n) + h(n) combines path cost g(n) and heuristic estimate h(n). Admissible heuristics satisfy 0 <= h(n) <= h*(n), ensuring optimality of A* search. IDA* reduces memory complexity from O(b^d) to O(bd).',
    'approved',
    null,
    'Meera Krishnan',
    'meera.krishnan_cs26@gla.ac.in',
    115,
    now() - interval '6 days'
  ),
  (
    '11111111-1111-4111-8111-111111111107',
    'Uninformed Search Strategies (BFS & DFS)',
    'Foundations of AI',
    'Semester 1',
    'Unit 2',
    'Lecture notes on Breadth-First Search, Depth-First Search, Uniform Cost Search, Iterative Deepening, and completeness/optimality comparisons.',
    array['ai', 'bfs', 'dfs', 'search'],
    'PDF',
    'FoundationsAI_Unit2_UninformedSearch.pdf',
    null,
    'seed/cs108/FoundationsAI_Unit2_UninformedSearch.pdf',
    '1.4 MB',
    13,
    'BFS uses a FIFO queue and guarantees the shallowest goal in O(b^d) time and space. DFS uses a LIFO stack with O(bm) memory. Uniform Cost Search expands the lowest cumulative cost node g(n) using a min-priority queue.',
    'approved',
    null,
    'Harshvardhan Joshi',
    'harshvardhan.joshi_cs26@gla.ac.in',
    64,
    now() - interval '7 days'
  ),
  (
    '11111111-1111-4111-8111-111111111108',
    'Vector Spaces & Linear Independence',
    'Linear Algebra',
    'Semester 1',
    'Unit 2',
    'Axioms of vector spaces, subspaces, span, basis, dimension, and rank-nullity theorem with solved university exam problems.',
    array['vector-spaces', 'basis', 'rank-nullity'],
    'PDF',
    'LinearAlgebra_Unit2_VectorSpaces.pdf',
    null,
    'seed/ma101/LinearAlgebra_Unit2_VectorSpaces.pdf',
    '1.6 MB',
    15,
    'Subspaces & Linear Independence: c1*v1 + c2*v2 + ... + ck*vk = 0 implies all scalars are zero. Rank-Nullity Theorem: rank(A) + nullity(A) = n for any m x n matrix A.',
    'approved',
    null,
    'Karthik Subramanian',
    'karthik.s_cs26@gla.ac.in',
    76,
    now() - interval '2 days'
  ),
  (
    '11111111-1111-4111-8111-111111111109',
    'Exception Handling & Custom Exceptions in Java',
    'Programming in Java',
    'Semester 1',
    'Unit 4',
    'Detailed Unit 4 notes covering try-catch-finally blocks, checked vs unchecked exceptions, throws clause, try-with-resources, and custom exception subclasses.',
    array['java', 'exceptions', 'try-catch'],
    'PDF',
    'Java_Unit4_ExceptionHandling.pdf',
    null,
    'seed/cs102/Java_Unit4_ExceptionHandling.pdf',
    '1.5 MB',
    10,
    'Exception Hierarchy & Checked vs Unchecked Exceptions: try-catch-finally blocks, throws declaration, try-with-resources AutoCloseable, and custom exception subclasses extending java.lang.Exception.',
    'pending',
    null,
    'Vikramaditya Rao',
    'vikram.rao_cs26@gla.ac.in',
    0,
    now() - interval '3 hours'
  ),
  (
    '11111111-1111-4111-8111-111111111110',
    'SR, JK & D Flip-Flops Excitation Tables',
    'Digital Electronics',
    'Semester 1',
    'Unit 3',
    'Sequential circuit fundamentals: latches vs edge-triggered flip-flops, race-around condition in JK, master-slave configuration, and excitation tables.',
    array['flip-flops', 'sequential-logic', 'jk'],
    'PDF',
    'DigitalElectronics_Unit3_FlipFlops.pdf',
    null,
    'seed/ec104/DigitalElectronics_Unit3_FlipFlops.pdf',
    '2.1 MB',
    12,
    'Characteristic Equations of Flip-Flops: D Q(t+1) = D, JK Q(t+1) = JQ'' + K''Q, T Q(t+1) = T xor Q. Master-slave JK configuration prevents the race-around condition.',
    'pending',
    null,
    'Priya Deshmukh',
    'priya.deshmukh_ec26@gla.ac.in',
    0,
    now() - interval '8 hours'
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    'Gaussian Elimination & Echelon Form Solved Sheets',
    'Linear Algebra',
    'Semester 1',
    'Unit 1',
    'Worked examples of row-echelon form (REF), reduced row-echelon form (RREF), homogeneous systems, and rank computation.',
    array['gaussian-elimination', 'rref', 'matrices'],
    'PDF',
    'LinearAlgebra_Unit1_GaussianElimination.pdf',
    null,
    'seed/ma101/LinearAlgebra_Unit1_GaussianElimination.pdf',
    '1.1 MB',
    9,
    'Elementary Row Operations preserve solution sets of Ax = b. Rouche-Capelli Consistency Criterion: system is consistent iff rank(A) = rank([A|b]).',
    'pending',
    null,
    'Bhumi Agrawal',
    'bhumi.agrawal_cs26@gla.ac.in',
    0,
    now() - interval '2 hours'
  ),
  (
    '11111111-1111-4111-8111-111111111112',
    'Multiplexers & Decoders Handwritten Draft',
    'Digital Electronics',
    'Semester 1',
    'Unit 2',
    'Initial handwritten notes for 4:1 MUX, 8:1 MUX implementation of Boolean functions, and 3-to-8 line decoders.',
    array['mux', 'decoder', 'combinational'],
    'PDF',
    'DigitalElectronics_Unit2_MUX_Draft.pdf',
    null,
    'seed/ec104/DigitalElectronics_Unit2_MUX_Draft.pdf',
    '780 KB',
    6,
    'Multiplexer Data Selection: Y = S1''S0''I0 + S1''S0I1 + S1S0''I2 + S1S0I3 for 4:1 MUX and Shannon expansion implementation.',
    'rejected',
    'Pages 3-4 truth tables are cropped on the margin; please upload a clearer PDF with complete pin diagrams.',
    'Bhumi Agrawal',
    'bhumi.agrawal_cs26@gla.ac.in',
    0,
    now() - interval '3 days'
  )
on conflict (id) do nothing;

insert into public.bookmarks (user_email, note_id)
values
  ('bhumi.agrawal_cs26@gla.ac.in', '11111111-1111-4111-8111-111111111101'),
  ('bhumi.agrawal_cs26@gla.ac.in', '11111111-1111-4111-8111-111111111104')
on conflict (user_email, note_id) do nothing;

insert into public.reports (id, note_id, note_title, reason, reporter_email, status)
values
  (
    '22222222-2222-4222-8222-222222222201',
    '11111111-1111-4111-8111-111111111105',
    'Boolean Algebra & Karnaugh Map Simplification',
    'Page 4 K-map diagram is cropped on the right edge.',
    'rohan.kulkarni_cs26@gla.ac.in',
    'open'
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    '11111111-1111-4111-8111-111111111107',
    'Uninformed Search Strategies (BFS & DFS)',
    'Tagged as Unit 2, but section 2.2 includes Uniform Cost Search exercises from Unit 3.',
    'ananya.sharma_cs26@gla.ac.in',
    'open'
  )
on conflict (id) do nothing;
