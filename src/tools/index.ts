import type { ToolDefinition } from "../server.js";
import { getSessionStatus } from "./get-session-status.js";
import { startLogin } from "./start-login.js";
import { closeSession } from "./close-session.js";
import { getMyProfile } from "./get-my-profile.js";
import { getPersonProfile } from "./get-person-profile.js";
import { searchPeople } from "./search-people.js";
import { getCompanyProfile } from "./get-company-profile.js";
import { searchCompanies } from "./search-companies.js";
import { searchJobs } from "./search-jobs.js";
import { getJobDetails } from "./get-job-details.js";
import { getFeed } from "./get-feed.js";
import { sendMessage } from "./send-message.js";
import { createPost } from "./create-post.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function allTools(): ToolDefinition<any>[] {
  return [
    getSessionStatus,
    startLogin,
    closeSession,
    getMyProfile,
    getPersonProfile,
    searchPeople,
    getCompanyProfile,
    searchCompanies,
    searchJobs,
    getJobDetails,
    getFeed,
    sendMessage,
    createPost,
  ];
}
