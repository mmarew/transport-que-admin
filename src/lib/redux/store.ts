import { combineReducers, configureStore } from "@reduxjs/toolkit";
import { api } from "./api";
import authReducer, {
  logout as logoutAction,
  setAuth,
} from "./slices/authSlice";
import queueReducer from "./slices/queueSlice";

const appReducer = combineReducers({
  auth: authReducer,
  queue: queueReducer,
  [api.reducerPath]: api.reducer,
});

const rootReducer = (
  state: ReturnType<typeof appReducer> | undefined,
  action: Parameters<typeof appReducer>[1],
) => {
  if (logoutAction.match(action) || setAuth.match(action)) {
    // Discard cached queue data when the authenticated identity changes.
    state = undefined;
  }
  return appReducer(state, action);
};

export const store = configureStore({
  reducer: rootReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(api.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
