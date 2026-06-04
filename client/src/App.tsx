import { useEffect, useState } from 'react'
import { auth, signInWithGoogle, logout, db, handleFirestoreError, OperationType } from './lib/firebase'
import { onAuthStateChanged, User } from 'firebase/auth'
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, deleteDoc, doc, setDoc, getDoc, updateDoc } from 'firebase/firestore'
import { LogIn, LogOut, Plus, Trash2, StickyNote, X, Check, Folder, FolderPlus, FolderOpen } from 'lucide-react'
import { ErrorBoundary } from 'react-error-boundary'
import ReactMarkdown from 'react-markdown'

interface Note {
  id: string;
  content: string;
  userId: string;
  folderId?: string;
  createdAt: any;
}

interface Folder {
  id: string;
  name: string;
  createdAt: any;
}

function ErrorFallback({ error, resetErrorBoundary }: { error: Error, resetErrorBoundary: () => void }) {
  let errorMessage = "An unexpected error occurred.";
  try {
    const parsedError = JSON.parse(error.message);
    if (parsedError.error) {
      errorMessage = `Firestore Error: ${parsedError.error} (Op: ${parsedError.operationType})`;
    }
  } catch (e) {
    errorMessage = error.message;
  }

  return (
    <div className="p-4 bg-destructive/10 border border-destructive rounded-lg text-destructive">
      <h2 className="font-bold mb-2">Something went wrong:</h2>
      <pre className="text-sm whitespace-pre-wrap mb-4">{errorMessage}</pre>
      <button 
        onClick={resetErrorBoundary}
        className="px-4 py-2 bg-destructive text-destructive-foreground rounded hover:bg-destructive/90 transition-colors"
      >
        Try again
      </button>
    </div>
  )
}

function NotesApp({ user }: { user: User }) {
  const [notes, setNotes] = useState<Note[]>([])
  const [folders, setFolders] = useState<Folder[]>([])
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null)
  const [noteContent, setNoteContent] = useState('')
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [newFolderName, setNewFolderName] = useState('')
  const [showFolderInput, setShowFolderInput] = useState(false)

  // Fetch Folders
  useEffect(() => {
    const q = query(collection(db, `users/${user.uid}/folders`))
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const foldersData: Folder[] = []
      snapshot.forEach((doc) => {
        foldersData.push({ id: doc.id, ...doc.data() } as Folder)
      })
      setFolders(foldersData)
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/folders`)
    })
    return () => unsubscribe()
  }, [user.uid])

  // Fetch Notes
  useEffect(() => {
    const q = query(collection(db, `users/${user.uid}/notes`))
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const notesData: Note[] = []
      snapshot.forEach((doc) => {
        notesData.push({ id: doc.id, ...doc.data() } as Note)
      })
      setNotes(notesData)
      setLoading(false)
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/notes`)
    })
    return () => unsubscribe()
  }, [user.uid])

  const createFolder = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newFolderName.trim()) return
    const path = `users/${user.uid}/folders`
    try {
      await addDoc(collection(db, path), {
        name: newFolderName,
        createdAt: serverTimestamp()
      })
      setNewFolderName('')
      setShowFolderInput(false)
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path)
    }
  }

  const deleteFolder = async (e: React.MouseEvent, folderId: string) => {
    e.stopPropagation()
    if (!confirm('Are you sure? Notes in this folder will remain but become uncategorized.')) return
    const path = `users/${user.uid}/folders/${folderId}`
    try {
      await deleteDoc(doc(db, path))
      if (selectedFolderId === folderId) setSelectedFolderId(null)
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path)
    }
  }

  const saveNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!noteContent.trim()) return

    const path = `users/${user.uid}/notes`
    try {
      if (editingNoteId) {
        await updateDoc(doc(db, path, editingNoteId), {
          content: noteContent,
          folderId: selectedFolderId || null
        })
      } else {
        await addDoc(collection(db, path), {
          content: noteContent,
          userId: user.uid,
          folderId: selectedFolderId || null,
          createdAt: serverTimestamp()
        })
      }
      setNoteContent('')
      setEditingNoteId(null)
    } catch (error) {
      handleFirestoreError(error, editingNoteId ? OperationType.UPDATE : OperationType.CREATE, editingNoteId ? `${path}/${editingNoteId}` : path)
    }
  }

  const startEdit = (note: Note) => {
    setEditingNoteId(note.id)
    setNoteContent(note.content)
    setSelectedFolderId(note.folderId || null)
  }

  const cancelEdit = () => {
    setEditingNoteId(null)
    setNoteContent('')
  }

  const deleteNote = async (e: React.MouseEvent, noteId: string) => {
    e.stopPropagation()
    const path = `users/${user.uid}/notes/${noteId}`
    try {
      await deleteDoc(doc(db, path))
      if (editingNoteId === noteId) cancelEdit()
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path)
    }
  }

  const filteredNotes = selectedFolderId 
    ? notes.filter(n => n.folderId === selectedFolderId)
    : notes

  return (
    <div className="w-full max-w-6xl flex flex-col md:flex-row gap-8">
      {/* Sidebar */}
      <aside className="w-full md:w-64 shrink-0 space-y-4">
        <div className="flex items-center justify-between px-2">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Folders</h2>
          <button 
            onClick={() => setShowFolderInput(!showFolderInput)}
            className="p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
          >
            <Plus size={16} />
          </button>
        </div>

        {showFolderInput && (
          <form onSubmit={createFolder} className="px-2">
            <input
              autoFocus
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="New folder name..."
              className="w-full px-3 py-1.5 text-sm rounded-md border bg-background focus:ring-1 focus:ring-primary outline-none"
              onBlur={() => !newFolderName && setShowFolderInput(false)}
            />
          </form>
        )}

        <nav className="space-y-1">
          <button
            onClick={() => setSelectedFolderId(null)}
            className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg transition-colors ${!selectedFolderId ? 'bg-primary/10 text-primary font-medium' : 'hover:bg-muted text-muted-foreground'}`}
          >
            <div className="flex items-center gap-2">
              <StickyNote size={18} />
              <span>All Notes</span>
            </div>
            <span className="text-xs opacity-60">{notes.length}</span>
          </button>

          {folders.map(folder => (
            <button
              key={folder.id}
              onClick={() => setSelectedFolderId(folder.id)}
              className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg transition-colors group ${selectedFolderId === folder.id ? 'bg-primary/10 text-primary font-medium' : 'hover:bg-muted text-muted-foreground'}`}
            >
              <div className="flex items-center gap-2 truncate">
                <Folder size={18} />
                <span className="truncate">{folder.name}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs opacity-60">{notes.filter(n => n.folderId === folder.id).length}</span>
                <button
                  onClick={(e) => deleteFolder(e, folder.id)}
                  className="opacity-0 group-hover:opacity-100 p-0.5 hover:text-destructive transition-all"
                >
                  <X size={14} />
                </button>
              </div>
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Area */}
      <div className="flex-1 space-y-6">
        <form onSubmit={saveNote} className="flex flex-col gap-2">
          <textarea
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            placeholder={editingNoteId ? "Edit note (Markdown supported)..." : "Write a note (Markdown supported)..."}
            className="w-full px-4 py-3 rounded-xl border bg-card focus:ring-2 focus:ring-primary outline-none min-h-[120px] resize-y shadow-sm"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs text-muted-foreground">
              {selectedFolderId ? (
                <span className="flex items-center gap-1">
                  Saving to <span className="font-medium text-foreground">{folders.find(f => f.id === selectedFolderId)?.name}</span>
                </span>
              ) : (
                <span>No folder selected (All Notes)</span>
              )}
            </div>
            <div className="flex gap-2">
              {editingNoteId && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="px-4 py-2 border rounded-lg hover:bg-muted transition-colors flex items-center gap-2 text-sm"
                >
                  <X size={18} />
                  Cancel
                </button>
              )}
              <button
                type="submit"
                className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-2 font-medium shadow-sm"
              >
                {editingNoteId ? <Check size={18} /> : <Plus size={18} />}
                {editingNoteId ? 'Update Note' : 'Add Note'}
              </button>
            </div>
          </div>
        </form>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-muted-foreground gap-4">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <p>Loading your notes...</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {filteredNotes.length === 0 ? (
              <div className="text-center py-20 border border-dashed rounded-2xl text-muted-foreground bg-muted/5">
                <StickyNote className="mx-auto mb-4 opacity-20" size={48} />
                <p className="text-lg">No notes found here.</p>
                <p className="text-sm">Start typing above to create your first note.</p>
              </div>
            ) : (
              filteredNotes.sort((a, b) => b.createdAt?.toMillis() - a.createdAt?.toMillis()).map((note) => (
                <div
                  key={note.id}
                  onClick={() => startEdit(note)}
                  className={`p-5 border rounded-2xl bg-card flex justify-between items-start group hover:shadow-lg transition-all cursor-pointer border-transparent hover:border-primary/20 ${editingNoteId === note.id ? 'ring-2 ring-primary bg-primary/[0.02]' : 'shadow-sm'}`}
                >
                  <div className="flex gap-4 w-full overflow-hidden">
                    <StickyNote className="text-primary shrink-0 mt-1 opacity-40 group-hover:opacity-100 transition-opacity" size={20} />
                    <div className="text-foreground markdown-body overflow-hidden w-full">
                      <ReactMarkdown>{note.content}</ReactMarkdown>
                    </div>
                  </div>
                  <button
                    onClick={(e) => deleteNote(e, note.id)}
                    className="text-muted-foreground hover:text-destructive p-2 opacity-0 group-hover:opacity-100 transition-all ml-2"
                    title="Delete note"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        // Ensure user document exists
        const userRef = doc(db, 'users', currentUser.uid)
        try {
          const userSnap = await getDoc(userRef)
          if (!userSnap.exists()) {
            await setDoc(userRef, {
              uid: currentUser.uid,
              displayName: currentUser.displayName,
              email: currentUser.email,
              photoURL: currentUser.photoURL,
              createdAt: serverTimestamp()
            })
          }
        } catch (error) {
          console.error("Error ensuring user document:", error)
        }
      }
      setUser(currentUser)
      setAuthReady(true)
    })
    return () => unsubscribe()
  }, [])

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-primary font-medium">Initializing...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center p-6 sm:p-12">
      <header className="w-full max-w-4xl flex justify-between items-center mb-12">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center text-primary-foreground font-bold text-xl">
            M
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Mimo Notes</h1>
        </div>

        {user ? (
          <div className="flex items-center gap-4">
            <div className="hidden sm:block text-right">
              <p className="text-sm font-medium">{user.displayName}</p>
              <p className="text-xs text-muted-foreground">{user.email}</p>
            </div>
            {user.photoURL && (
              <img 
                src={user.photoURL} 
                alt={user.displayName || 'User'} 
                className="w-10 h-10 rounded-full border"
                referrerPolicy="no-referrer"
              />
            )}
            <button
              onClick={logout}
              className="p-2 hover:bg-muted rounded-full transition-colors text-muted-foreground hover:text-foreground"
              title="Logout"
            >
              <LogOut size={20} />
            </button>
          </div>
        ) : (
          <button
            onClick={signInWithGoogle}
            className="px-6 py-2 bg-primary text-primary-foreground rounded-full font-medium hover:bg-primary/90 transition-all flex items-center gap-2 shadow-lg shadow-primary/20"
          >
            <LogIn size={18} />
            Sign in with Google
          </button>
        )}
      </header>

      <main className="w-full flex flex-col items-center">
        <ErrorBoundary FallbackComponent={ErrorFallback}>
          {user ? (
            <NotesApp user={user} />
          ) : (
            <div className="text-center py-20 space-y-6">
              <div className="relative inline-block">
                <div className="absolute -inset-4 bg-primary/10 rounded-full blur-2xl animate-pulse" />
                <StickyNote size={64} className="text-primary relative" />
              </div>
              <div className="space-y-2">
                <h2 className="text-3xl font-bold tracking-tight">Your thoughts, secured.</h2>
                <p className="text-muted-foreground max-w-md mx-auto">
                  Sign in to start taking private notes that sync across all your devices.
                </p>
              </div>
            </div>
          )}
        </ErrorBoundary>
      </main>

      <footer className="mt-auto pt-12 text-xs text-muted-foreground">
        &copy; {new Date().getFullYear()} Mimo Notes. All rights reserved.
      </footer>
    </div>
  )
}

export default App
