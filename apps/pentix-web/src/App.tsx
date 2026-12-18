/** Root shell rendering the PENTIX wordmark and the Pentix game. */
import { useState } from 'react'

import { AuthControls } from './auth/AuthControls.tsx'
import { AuthDialog } from './auth/AuthDialog.tsx'
import { useAuth, type AuthMode } from './auth/useAuth.ts'
import { Game } from './games/pentix/Game.tsx'
import { LoadingOverlay } from './loading/LoadingOverlay.tsx'

import './App.css'

function App() {
  const auth = useAuth()
  const [dialogMode, setDialogMode] = useState<AuthMode | undefined>(undefined)

  function openDialog(mode: AuthMode) {
    auth.clearError()
    setDialogMode(mode)
  }

  function closeDialog() {
    setDialogMode(undefined)
    auth.clearError()
  }

  // Only a confirmed session feeds the import, so a token under check sends
  // nothing and a rejected token leaves the page a guest.
  const token = auth.state.status === 'signed-in' ? auth.state.token : undefined

  return (
    <main className="shell">
      <header className="hero">
        <h1 className="hero__wordmark">PENTIX</h1>
        <AuthControls
          status={auth.state.status}
          name={auth.state.user?.name}
          busy={auth.busy}
          onOpen={openDialog}
          onLogout={() => {
            void auth.logOut()
          }}
        />
      </header>
      <Game
        playerName={auth.state.user?.name}
        playerId={auth.state.user?.id}
        token={token}
        restoring={auth.state.status === 'restoring'}
        isAdmin={auth.state.user?.isAdmin === true}
        onLoginRequired={() => openDialog('login')}
        onAuthRejected={auth.rejectToken}
      />
      {dialogMode !== undefined && (
        <AuthDialog
          mode={dialogMode}
          busy={auth.busy}
          error={auth.error}
          onClose={closeDialog}
          onSwitchMode={openDialog}
          onSubmit={(name, password) => {
            void auth.logIn(dialogMode, name, password).then((signedIn) => {
              if (signedIn) {
                setDialogMode(undefined)
              }
            })
          }}
        />
      )}
      <LoadingOverlay />
    </main>
  )
}

export default App