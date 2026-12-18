// src/components/loading/PageLoading.jsx
//
// The `loading` fallback for pages loaded with next/dynamic. It does two jobs:
//   - in the server's HTML it is a dark screen with a faint disc, so there is no white flash before the scripts arrive;
//   - once running, it holds the loading screen up (LoadingOverlay) for as long as the page is still being fetched.
// When the page arrives this unmounts, the hold is released, and the globe spins away (see loadingGate.js).
import React from 'react';
import { useLoadingGate } from './loadingGate.js';

const PageLoading = () => {
  useLoadingGate();
  return (
    <div className="gl-ssr" aria-busy="true">
      <span className="gl-ssr-disc" />
    </div>
  );
};

export default PageLoading;
