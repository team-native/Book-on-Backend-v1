import { app } from "./app";
import { env } from "./config/env";
import { runMigrations } from "./db/migrate";
import { startNotificationScheduler } from "./services/notification-scheduler";
import { initializeBookRecommendationStore } from "./services/book-recommendation";
import { startLoanHistoryScheduler } from "./services/loan-history-scheduler";
import { startBookBehaviorCleanup } from "./services/book-behavior";

runMigrations()
  .then(() => {
    initializeBookRecommendationStore();
    app.listen(env.port, () => {
      console.log(`Server is running on port ${env.port}`);
      startNotificationScheduler();
      startLoanHistoryScheduler();
      startBookBehaviorCleanup();
    });
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
