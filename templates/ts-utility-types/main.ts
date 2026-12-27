interface Task {
  id: number;
  title: string;
  done: boolean;
  notes?: string;
}

// Partial: every property is optional.
function update(task: Task, changes: Partial<Omit<Task, 'id'>>): Task {
  return { ...task, ...changes };
}

const task: Task = { id: 1, title: 'Learn utility types', done: false };
console.log(update(task, { done: true }));

type Summary = Pick<Task, 'id' | 'title'>;
const summary: Summary = { id: task.id, title: task.title };
console.log(summary);

const complete: Required<Task> = { ...task, notes: 'All properties present' };
console.log(complete.notes.length);

type Status = 'todo' | 'doing' | 'done';
const labels: Record<Status, string> = {
  todo: 'To do',
  doing: 'In progress',
  done: 'Done',
};
console.log(labels.doing);

type Open = Exclude<Status, 'done'>;
const open: Open[] = ['todo', 'doing'];
console.log(open);

const locked: Readonly<Task> = task;
console.log(locked.title);

// ReturnType and Awaited read the types of existing functions.
async function load() {
  return { tasks: [task], total: 1 };
}
type Loaded = Awaited<ReturnType<typeof load>>;
const page: Loaded = await load();
console.log(page.total);
