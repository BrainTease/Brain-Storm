// Navigation parameter types live in their own module so screens can depend on
// them without importing the navigator (which imports the screens) — this
// breaks the navigation <-> screens circular dependency.
export type RootStackParamList = {
  Main: undefined;
  CourseDetail: { courseId: string };
};

export type MainTabParamList = {
  Discovery: undefined;
  Profile: undefined;
};
