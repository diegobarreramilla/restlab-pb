import { createSlice } from '@reduxjs/toolkit';

/**
 * Which code of the user's server answered each request. `ports` has the collections it is on for, by uid, with the port of
 * their server; `sends` what the last send of each request ran, by the uid of the request. Neither is saved, so it is off
 * every time Routejay opens.
 */
const codeTraceSlice = createSlice({
  name: 'codeTrace',
  initialState: { ports: {}, sends: {} },
  reducers: {
    codeTraceTurnedOn: (state, action) => {
      state.ports[action.payload.collectionUid] = action.payload.port;
    },
    codeTraceTurnedOff: (state, action) => {
      delete state.ports[action.payload];
    },
    // Without `requestUid` the send is not followed, and what an earlier one ran does not stay beside a newer answer.
    codeTraceSendStarted: (state, action) => {
      const { itemUid, requestUid } = action.payload;
      if (requestUid) state.sends[itemUid] = { requestUid, isDone: false };
      else delete state.sends[itemUid];
    },
    codeTraceSendDone: (state, action) => {
      const { itemUid, requestUid, result } = action.payload;
      if (state.sends[itemUid]?.requestUid === requestUid) state.sends[itemUid] = { requestUid, isDone: true, ...result };
    }
  }
});

export const { codeTraceTurnedOn, codeTraceTurnedOff, codeTraceSendStarted, codeTraceSendDone } = codeTraceSlice.actions;

export default codeTraceSlice.reducer;
