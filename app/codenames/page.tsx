'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ThemeIconButton } from '@/lib/codenames/theme';
import { ShareListLink } from '@/components/codenames/ShareListLink';
import { shrinkForUpload } from '@/lib/codenames/shrink-image';
import Link from 'next/link';
import { getWordLists, type WordListInfo } from '@/lib/codenames/words';
import { getImageLists, type ImageListInfo } from '@/lib/codenames/images';
import { generateGameCode } from '@/lib/codenames/game';

export default function CodenamesPage() {
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<'join' | 'create' | 'manage'>('join');

    // Join state
    const [joinCode, setJoinCode] = useState<string>('');
    const [joinView, setJoinView] = useState<'table' | 'spymaster' | null>(null);

    // Create state
    const [createView, setCreateView] = useState<'table' | 'spymaster' | null>(null);
    const [createMode, setCreateMode] = useState<'word' | 'image'>('word');
    const [createVariant, setCreateVariant] = useState<string>('');
    const [wordLists, setWordLists] = useState<WordListInfo[]>([]);
    const [imageLists, setImageLists] = useState<ImageListInfo[]>([]);

    // Upload state
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [uploadMode, setUploadMode] = useState<'new' | 'existing'>('new');
    const [groupName, setGroupName] = useState<string>('');
    const [selectedGroupId, setSelectedGroupId] = useState<string>('');
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<string>('');
    // Set when the page was opened from a shared "add photos" link (?upload=<folder>)
    const [linkedList, setLinkedList] = useState<string>('');

    // Manage state
    const [manageSubTab, setManageSubTab] = useState<'lists' | 'upload' | 'create'>('lists');
    const [selectedList, setSelectedList] = useState<string>('');
    const [selectedListType, setSelectedListType] = useState<'word' | 'image' | null>(null);
    const [wordListWords, setWordListWords] = useState<any[]>([]);
    const [imageListImages, setImageListImages] = useState<any[]>([]);
    const [newWord, setNewWord] = useState<string>('');
    const [bulkAddWords, setBulkAddWords] = useState<string>('');
    const [isBulkMode, setIsBulkMode] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    // Create list state
    const [createListType, setCreateListType] = useState<'word' | 'image'>('word');
    const [newListName, setNewListName] = useState<string>('');
    const [bulkWords, setBulkWords] = useState<string>('');
    const [isCreating, setIsCreating] = useState(false);

    useEffect(() => {
        // Load available word lists and image lists
        getWordLists().then(setWordLists);
        getImageLists().then(setImageLists);

        const linked = new URLSearchParams(window.location.search).get('upload');
        if (linked) {
            setActiveTab('manage');
            setManageSubTab('upload');
            setUploadMode('existing');
            setSelectedGroupId(linked);
            setLinkedList(linked);
        }
    }, []);

    const handleJoin = async () => {
        if (!joinCode || !joinView) return;

        try {
            console.log(`🎮 [Frontend] Joining game: ${joinCode}`);
            const response = await fetch(`/api/codenames/game-sessions?code=${joinCode}`);
            const result = await response.json();

            if (response.ok) {
                const session = result.session;
                console.log('✅ [Frontend] Found session:', session.session_code);

                const params = new URLSearchParams({
                    code: joinCode,
                    mode: session.mode,
                    variant: session.variant,
                    view: joinView
                });

                if (joinView === 'table') {
                    router.push(`/codenames/table?${params.toString()}`);
                } else {
                    router.push(`/codenames/spymaster?${params.toString()}`);
                }
            } else {
                console.error('❌ [Frontend] Session not found:', result.error);
                alert(`Game code "${joinCode}" not found or has expired. Please check the code and try again, or create a new game.`);
            }
        } catch (error) {
            console.error('💥 [Frontend] Error joining game:', error);
            alert('Failed to join game. Please try again.');
        }
    };

    const handleCreate = async () => {
        if (!createView || !createVariant) return;

        try {
            console.log('🎮 [Frontend] Creating game session...');
            const response = await fetch('/api/codenames/game-sessions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    mode: createMode,
                    variant: createVariant
                })
            });

            const result = await response.json();

            if (response.ok) {
                console.log('✅ [Frontend] Created session:', result.session.session_code);
                const params = new URLSearchParams({
                    code: result.session.session_code,
                    mode: createMode,
                    variant: createVariant,
                    view: createView
                });

                if (createView === 'table') {
                    router.push(`/codenames/table?${params.toString()}`);
                } else {
                    router.push(`/codenames/spymaster?${params.toString()}`);
                }
            } else {
                console.error('❌ [Frontend] Failed to create session:', result.error);
                alert(`Failed to create game: ${result.error}`);
            }
        } catch (error) {
            console.error('💥 [Frontend] Error creating session:', error);
            alert('Failed to create game');
        }
    };

    const availableVariants = createMode === 'word' ? wordLists : imageLists;
    const canJoin = joinCode.length === 6 && joinView !== null;
    const canCreate = createView !== null && createVariant !== '';
    const linkedListName = imageLists.find(l => l.folder === linkedList)?.name;
    const canUpload = selectedFiles.length > 0 &&
        ((uploadMode === 'new' && groupName.trim() !== '') ||
            (uploadMode === 'existing' && selectedGroupId !== ''));

    // Load list content based on type
    const loadListContent = async (listId: string, type: 'word' | 'image') => {
        if (!listId) return;

        setIsLoading(true);
        try {
            console.log(`📖 [Frontend] Loading ${type}s for list: ${listId}`);
            const endpoint = type === 'word' ? 'manage-words' : 'manage-images';
            const response = await fetch(`/api/codenames/${endpoint}?listId=${listId}`);
            const result = await response.json();

            if (response.ok) {
                if (type === 'word') {
                    setWordListWords(result.words);
                    console.log(`✅ [Frontend] Loaded ${result.words.length} words`);
                } else {
                    setImageListImages(result.images);
                    console.log(`✅ [Frontend] Loaded ${result.images.length} images`);
                }
            } else {
                console.error(`❌ [Frontend] Failed to load ${type}s:`, result.error);
                alert(`Failed to load ${type}s: ${result.error}`);
            }
        } catch (error) {
            console.error(`💥 [Frontend] Error loading ${type}s:`, error);
            alert(`Failed to load ${type}s`);
        } finally {
            setIsLoading(false);
        }
    };

    const addWord = async () => {
        if (!selectedList || selectedListType !== 'word' || !newWord.trim()) return;

        try {
            console.log(`➕ [Frontend] Adding word: ${newWord.trim()}`);
            const response = await fetch('/api/codenames/manage-words', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    listId: selectedList,
                    word: newWord.trim()
                })
            });

            const result = await response.json();

            if (response.ok) {
                setWordListWords(prev => [...prev, result.word].sort((a, b) => a.word.localeCompare(b.word)));
                setNewWord('');
                console.log(`✅ [Frontend] Added word: ${result.word.word}`);
            } else {
                console.error('❌ [Frontend] Failed to add word:', result.error);
                alert(`Failed to add word: ${result.error}`);
            }
        } catch (error) {
            console.error('💥 [Frontend] Error adding word:', error);
            alert('Failed to add word');
        }
    };

    const addBulkWords = async () => {
        if (!selectedList || selectedListType !== 'word' || !bulkAddWords.trim()) return;

        const words = bulkAddWords
            .split(',')
            .map(word => word.trim())
            .filter(word => word.length > 0);

        if (words.length === 0) return;

        try {
            console.log(`📦 [Frontend] Adding ${words.length} words:`, words);
            const response = await fetch('/api/codenames/manage-words', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    listId: selectedList,
                    words: words
                })
            });

            const result = await response.json();

            if (response.ok) {
                // Add all new words to the list
                const newWords = result.words || [];
                setWordListWords(prev => [...prev, ...newWords].sort((a, b) => a.word.localeCompare(b.word)));
                setBulkAddWords('');
                console.log(`✅ [Frontend] Added ${newWords.length} words`);
                alert(`Successfully added ${newWords.length} words to the list!`);
            } else {
                console.error('❌ [Frontend] Failed to add words:', result.error);
                alert(`Failed to add words: ${result.error}`);
            }
        } catch (error) {
            console.error('💥 [Frontend] Error adding words:', error);
            alert('Failed to add words');
        }
    };

    const removeWord = async (wordId: string) => {
        if (!selectedList || selectedListType !== 'word') return;

        try {
            console.log(`🗑️ [Frontend] Removing word: ${wordId}`);
            const response = await fetch(`/api/codenames/manage-words?listId=${selectedList}&wordId=${wordId}`, {
                method: 'DELETE'
            });

            const result = await response.json();

            if (response.ok) {
                setWordListWords(prev => prev.filter(word => word.id !== wordId));
                console.log(`✅ [Frontend] Removed word: ${wordId}`);
            } else {
                console.error('❌ [Frontend] Failed to remove word:', result.error);
                alert(`Failed to remove word: ${result.error}`);
                // Reload the list to show current state
                loadListContent(selectedList, 'word');
            }
        } catch (error) {
            console.error('💥 [Frontend] Error removing word:', error);
            alert('Failed to remove word');
            // Reload the list to show current state
            loadListContent(selectedList, 'word');
        }
    };

    // Handle list selection change
    const handleListSelection = (value: string) => {
        if (!value) {
            setSelectedList('');
            setSelectedListType(null);
            setWordListWords([]);
            setImageListImages([]);
            return;
        }

        const [type, id] = value.split(':');
        setSelectedList(id);
        setSelectedListType(type as 'word' | 'image');

        // Clear previous data
        setWordListWords([]);
        setImageListImages([]);
        setNewWord('');
        setBulkAddWords('');
        setIsBulkMode(false);

        // Load new data
        loadListContent(id, type as 'word' | 'image');
    };

    // Get all available lists combined
    const allLists = [
        ...wordLists.map(list => ({ ...list, type: 'word' as const, id: list.filename })),
        ...imageLists
            .filter(list => list.is_user_created)
            .map(list => ({ ...list, type: 'image' as const, id: list.folder }))
    ];

    const removeImage = async (imageId: string) => {
        if (!selectedList || selectedListType !== 'image') return;

        try {
            console.log(`🗑️ [Frontend] Removing image: ${imageId}`);
            const response = await fetch(`/api/codenames/manage-images?listId=${selectedList}&imageId=${imageId}`, {
                method: 'DELETE'
            });

            const result = await response.json();

            if (response.ok) {
                setImageListImages(prev => prev.filter(img => img.id !== imageId));
                console.log(`✅ [Frontend] Removed image: ${imageId}`);
            } else {
                console.error('❌ [Frontend] Failed to remove image:', result.error);
                alert(`Failed to remove image: ${result.error}`);
                // Reload the list to show current state
                loadListContent(selectedList, 'image');
            }
        } catch (error) {
            console.error('💥 [Frontend] Error removing image:', error);
            alert('Failed to remove image');
            // Reload the list to show current state
            loadListContent(selectedList, 'image');
        }
    };

    const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files || []);
        setSelectedFiles(files);
    };

    const handleUpload = async () => {
        if (!canUpload) return;

        const files = [...selectedFiles];
        setIsUploading(true);

        // One photo per request: phone photos are big and hosts cap request size.
        let folder = uploadMode === 'existing' ? selectedGroupId : '';
        let uploaded = 0;
        let failed = 0;
        let fatalError = '';

        for (let i = 0; i < files.length; i++) {
            setUploadProgress(`Uploading ${i + 1} of ${files.length}…`);
            try {
                const file = await shrinkForUpload(files[i]);
                const formData = new FormData();
                formData.append('files', file);
                if (!folder) {
                    formData.append('mode', 'new');
                    formData.append('groupName', groupName.trim());
                } else {
                    formData.append('mode', 'existing');
                    formData.append('groupId', folder);
                }

                const response = await fetch('/api/codenames/upload-images', { method: 'POST', body: formData });
                const result = await response.json().catch(() => ({}));

                if (response.ok && result.uploadedCount > 0) {
                    uploaded++;
                    if (!folder && result.group?.folder) folder = result.group.folder;
                } else if (!response.ok) {
                    const err: string = result.error || `Upload failed (${response.status})`;
                    if (err.includes('Bucket not found')) {
                        fatalError = 'Storage bucket not found. Please create the "codenames-images" bucket in your Supabase Storage dashboard.';
                        break;
                    }
                    if (err.includes('already exists')) {
                        fatalError = 'Group name already exists. Try a different name or add to existing group.';
                        break;
                    }
                    failed++;
                } else {
                    failed++;
                }
            } catch (error) {
                console.error('Upload error:', error);
                failed++;
            }
        }

        if (fatalError) {
            setUploadProgress(`Error: ${fatalError}`);
        } else if (uploaded === 0) {
            setUploadProgress('Error: none of the photos uploaded. Check your connection and try again.');
        } else {
            setUploadProgress(failed > 0
                ? `Added ${uploaded} of ${files.length} photos (${failed} failed)`
                : `Success! Added ${uploaded} photo${uploaded === 1 ? '' : 's'}`);
            setSelectedFiles([]);
            if (!linkedList) {
                setGroupName('');
                setSelectedGroupId('');
            }
            getImageLists().then(setImageLists);
            const fileInput = document.getElementById('file-upload') as HTMLInputElement;
            if (fileInput) fileInput.value = '';
        }
        setIsUploading(false);
    };

    // Create new list function
    const createNewList = async () => {
        if (!newListName.trim()) return;

        setIsCreating(true);
        try {
            console.log(`🆕 [Frontend] Creating new ${createListType} list: ${newListName.trim()}`);

            // Parse words for word lists
            let words: string[] = [];
            if (createListType === 'word' && bulkWords.trim()) {
                words = bulkWords
                    .split(',')
                    .map(word => word.trim())
                    .filter(word => word.length > 0);
                console.log(`📝 [Frontend] Parsed ${words.length} words:`, words);
            }

            const response = await fetch('/api/codenames/create-list', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: createListType,
                    name: newListName.trim(),
                    words: words.length > 0 ? words : undefined
                })
            });

            const result = await response.json();

            if (response.ok) {
                console.log(`✅ [Frontend] Created ${createListType} list: ${result.list.name}`);
                if (result.wordsAdded > 0) {
                    console.log(`✅ [Frontend] Added ${result.wordsAdded} words to the list`);
                }

                // Reset form
                setNewListName('');
                setBulkWords('');

                // Refresh the lists
                console.log('🔄 [Frontend] Refreshing lists...');
                if (createListType === 'word') {
                    getWordLists().then(setWordLists);
                } else {
                    getImageLists().then(setImageLists);
                }

                const wordCountMsg = result.wordsAdded > 0 ? ` with ${result.wordsAdded} words` : '';
                alert(`Successfully created ${createListType} list: "${result.list.name}"${wordCountMsg}`);
            } else {
                console.error('❌ [Frontend] Failed to create list:', result.error);
                alert(`Failed to create list: ${result.error}`);
            }
        } catch (error) {
            console.error('💥 [Frontend] Error creating list:', error);
            alert('Failed to create list');
        } finally {
            setIsCreating(false);
        }
    };

    return (
        <main className="h-dvh w-screen flex flex-col items-center py-4 sm:py-8 overflow-y-auto overflow-x-hidden bg-[#fafafa] dark:bg-gray-950">
            <div className="w-full max-w-6xl px-3 sm:px-8 mb-4 sm:mb-8 flex justify-between items-center gap-2">
                <Link
                    href="/"
                    className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors font-semibold"
                >
                    Home
                </Link>
                <h1 className="text-3xl sm:text-6xl font-bold text-gray-900 dark:text-gray-100">Codenames</h1>
                <ThemeIconButton />
            </div>

            <div className="w-full max-w-4xl px-3 sm:px-8 pb-8">
                {/* Tab Selection */}
                <div className="flex gap-1 sm:gap-4 mb-4 sm:mb-8">
                    <button
                        onClick={() => setActiveTab('join')}
                        className={`flex-1 px-1 sm:px-8 py-3 sm:py-4 rounded-t-lg font-semibold text-sm sm:text-xl transition-colors ${activeTab === 'join'
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                            }`}
                    >
                        Join Game
                    </button>
                    <button
                        onClick={() => setActiveTab('create')}
                        className={`flex-1 px-1 sm:px-8 py-3 sm:py-4 rounded-t-lg font-semibold text-sm sm:text-xl transition-colors ${activeTab === 'create'
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                            }`}
                    >
                        Create Game
                    </button>
                    <button
                        onClick={() => setActiveTab('manage')}
                        className={`flex-1 px-1 sm:px-8 py-3 sm:py-4 rounded-t-lg font-semibold text-sm sm:text-xl transition-colors ${activeTab === 'manage'
                            ? 'bg-orange-600 text-white'
                            : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                            }`}
                    >
                        Manage Lists
                    </button>
                </div>

                {/* Join Section */}
                {activeTab === 'join' && (
                    <div className="bg-gray-50 dark:bg-gray-800 rounded-b-lg p-4 sm:p-8 flex flex-col gap-6">
                        <div>
                            <label className="block text-lg font-semibold text-gray-800 dark:text-gray-100 mb-2">
                                Game Code:
                            </label>
                            <input
                                type="text"
                                value={joinCode}
                                onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                                placeholder="Enter 6-character code"
                                className="w-full px-4 py-3 rounded-lg border-2 border-gray-300 dark:border-gray-600 text-lg uppercase font-mono dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-500"
                                maxLength={6}
                            />
                        </div>

                        <div>
                            <label className="block text-lg font-semibold text-gray-800 dark:text-gray-100 mb-2">
                                View:
                            </label>
                            <div className="flex gap-4">
                                <button
                                    onClick={() => setJoinView('table')}
                                    className={`flex-1 px-8 py-4 rounded-lg font-semibold text-lg transition-colors ${joinView === 'table'
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                        }`}
                                >
                                    Table
                                </button>
                                <button
                                    onClick={() => setJoinView('spymaster')}
                                    className={`flex-1 px-8 py-4 rounded-lg font-semibold text-lg transition-colors ${joinView === 'spymaster'
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                        }`}
                                >
                                    Spymaster
                                </button>
                            </div>
                        </div>

                        <button
                            onClick={handleJoin}
                            disabled={!canJoin}
                            className={`px-8 py-4 rounded-lg font-semibold text-xl transition-colors ${canJoin
                                ? 'bg-blue-600 text-white hover:bg-blue-700'
                                : 'bg-gray-300 dark:bg-gray-600 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                                }`}
                        >
                            Join Game
                        </button>
                    </div>
                )}

                {/* Create Section */}
                {activeTab === 'create' && (
                    <div className="bg-gray-50 dark:bg-gray-800 rounded-b-lg p-4 sm:p-8 flex flex-col gap-6">
                        <div>
                            <label className="block text-lg font-semibold text-gray-800 dark:text-gray-100 mb-2">
                                View:
                            </label>
                            <div className="flex gap-4">
                                <button
                                    onClick={() => setCreateView('table')}
                                    className={`flex-1 px-8 py-4 rounded-lg font-semibold text-lg transition-colors ${createView === 'table'
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                        }`}
                                >
                                    Table
                                </button>
                                <button
                                    onClick={() => setCreateView('spymaster')}
                                    className={`flex-1 px-8 py-4 rounded-lg font-semibold text-lg transition-colors ${createView === 'spymaster'
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                        }`}
                                >
                                    Spymaster
                                </button>
                            </div>
                        </div>

                        <div>
                            <label className="block text-lg font-semibold text-gray-800 dark:text-gray-100 mb-2">
                                Mode:
                            </label>
                            <div className="flex gap-4">
                                <button
                                    onClick={() => {
                                        setCreateMode('word');
                                        setCreateVariant('');
                                    }}
                                    className={`flex-1 px-8 py-4 rounded-lg font-semibold text-lg transition-colors ${createMode === 'word'
                                        ? 'bg-green-600 text-white'
                                        : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                        }`}
                                >
                                    Words
                                </button>
                                <button
                                    onClick={() => {
                                        setCreateMode('image');
                                        setCreateVariant('');
                                    }}
                                    className={`flex-1 px-8 py-4 rounded-lg font-semibold text-lg transition-colors ${createMode === 'image'
                                        ? 'bg-green-600 text-white'
                                        : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                        }`}
                                >
                                    Images
                                </button>
                            </div>
                        </div>

                        {availableVariants.length > 0 && (
                            <div>
                                <label className="block text-lg font-semibold text-gray-800 dark:text-gray-100 mb-2">
                                    Select {createMode === 'word' ? 'Word List' : 'Image Set'}:
                                </label>
                                <select
                                    value={createVariant}
                                    onChange={(e) => setCreateVariant(e.target.value)}
                                    className="w-full px-4 py-3 rounded-lg border-2 border-gray-300 dark:border-gray-600 text-lg dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-500"
                                >
                                    <option value="">Choose a {createMode === 'word' ? 'word list' : 'image set'}...</option>
                                    {availableVariants.map((variant) => {
                                        const key = createMode === 'word'
                                            ? (variant as WordListInfo).filename
                                            : (variant as ImageListInfo).folder;
                                        const value = createMode === 'word'
                                            ? (variant as WordListInfo).filename
                                            : (variant as ImageListInfo).folder;
                                        const isUserCreated = createMode === 'image' && (variant as any).is_user_created;
                                        return (
                                            <option key={key} value={value}>
                                                {variant.name}{isUserCreated ? ' (Custom)' : ''}
                                            </option>
                                        );
                                    })}
                                </select>
                            </div>
                        )}

                        <button
                            onClick={handleCreate}
                            disabled={!canCreate}
                            className={`px-8 py-4 rounded-lg font-semibold text-xl transition-colors ${canCreate
                                ? 'bg-blue-600 text-white hover:bg-blue-700'
                                : 'bg-gray-300 dark:bg-gray-600 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                                }`}
                        >
                            Create Game
                        </button>
                    </div>
                )}

                {/* Manage Section */}
                {activeTab === 'manage' && (
                    <div className="bg-gray-50 dark:bg-gray-800 rounded-b-lg p-4 sm:p-8 flex flex-col gap-5 sm:gap-8">
                        {!linkedList && (<>
                        <div className="text-center">
                            <h3 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">Manage Lists & Upload</h3>
                            <p className="text-gray-600 dark:text-gray-300">Edit word lists, manage images, and upload new content</p>
                        </div>

                        {/* Sub-tabs for Manage section */}
                        <div className="flex gap-2 sm:gap-4 justify-center">
                            <button
                                onClick={() => setManageSubTab('lists')}
                                className={`px-3 sm:px-6 py-2 sm:py-3 rounded-lg font-semibold text-sm sm:text-lg transition-colors ${manageSubTab === 'lists'
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                    }`}
                            >
                                Manage Lists
                            </button>
                            <button
                                onClick={() => setManageSubTab('create')}
                                className={`px-3 sm:px-6 py-2 sm:py-3 rounded-lg font-semibold text-sm sm:text-lg transition-colors ${manageSubTab === 'create'
                                    ? 'bg-purple-600 text-white'
                                    : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                    }`}
                            >
                                Create List
                            </button>
                            <button
                                onClick={() => setManageSubTab('upload')}
                                className={`px-3 sm:px-6 py-2 sm:py-3 rounded-lg font-semibold text-sm sm:text-lg transition-colors ${manageSubTab === 'upload'
                                    ? 'bg-green-600 text-white'
                                    : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                    }`}
                            >
                                Upload Images
                            </button>
                        </div>
                        </>)}

                        {/* Manage Lists Sub-section */}
                        {manageSubTab === 'lists' && (
                            <div className="bg-white dark:bg-gray-800 rounded-lg p-4 sm:p-6 border border-gray-200 dark:border-gray-700">
                                {/* Combined List Selector */}
                                <div className="mb-6">
                                    <label className="block text-lg font-semibold text-gray-800 dark:text-gray-100 mb-2">
                                        Select a List to Manage:
                                    </label>
                                    <select
                                        value={selectedListType && selectedList ? `${selectedListType}:${selectedList}` : ''}
                                        onChange={(e) => handleListSelection(e.target.value)}
                                        className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-lg dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-500"
                                    >
                                        <option value="">Choose a list to manage...</option>
                                        <optgroup label="Word Lists">
                                            {wordLists.map((list) => (
                                                <option key={`word:${list.filename}`} value={`word:${list.filename}`}>
                                                    {list.name}
                                                </option>
                                            ))}
                                        </optgroup>
                                        <optgroup label="Image Lists">
                                            {imageLists
                                                .filter(list => list.is_user_created)
                                                .map((list) => (
                                                    <option key={`image:${list.folder}`} value={`image:${list.folder}`}>
                                                        {list.name}
                                                    </option>
                                                ))}
                                        </optgroup>
                                    </select>
                                </div>

                                {/* Dynamic Content Based on Selection */}
                                {selectedList && selectedListType && (
                                    <div>
                                        {selectedListType === 'word' ? (
                                            <div>
                                                <h4 className="text-xl font-semibold text-gray-800 dark:text-gray-100 mb-4">
                                                    Words in &quot;{wordLists.find(l => l.filename === selectedList)?.name}&quot;
                                                </h4>

                                                {isLoading ? (
                                                    <div className="text-center py-4">
                                                        <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                                                        <p className="text-gray-600 dark:text-gray-300 mt-2">Loading words...</p>
                                                    </div>
                                                ) : (
                                                    <div>
                                                        {/* Add Mode Toggle */}
                                                        <div className="flex gap-2 mb-4">
                                                            <button
                                                                onClick={() => setIsBulkMode(false)}
                                                                className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${!isBulkMode
                                                                    ? 'bg-blue-600 text-white'
                                                                    : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                                                    }`}
                                                            >
                                                                Single Word
                                                            </button>
                                                            <button
                                                                onClick={() => setIsBulkMode(true)}
                                                                className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${isBulkMode
                                                                    ? 'bg-blue-600 text-white'
                                                                    : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                                                    }`}
                                                            >
                                                                Bulk Add
                                                            </button>
                                                        </div>

                                                        {/* Add New Word */}
                                                        {!isBulkMode ? (
                                                            <div className="flex gap-2 mb-4">
                                                                <input
                                                                    type="text"
                                                                    value={newWord}
                                                                    onChange={(e) => setNewWord(e.target.value)}
                                                                    placeholder="Enter a new word"
                                                                    className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-500"
                                                                    onKeyPress={(e) => e.key === 'Enter' && addWord()}
                                                                />
                                                                <button
                                                                    onClick={addWord}
                                                                    disabled={!newWord.trim()}
                                                                    className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
                                                                >
                                                                    Add Word
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <div className="mb-4">
                                                                <textarea
                                                                    value={bulkAddWords}
                                                                    onChange={(e) => setBulkAddWords(e.target.value)}
                                                                    placeholder="Paste words separated by commas&#10;e.g., apple, banana, cherry"
                                                                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-500"
                                                                    rows={3}
                                                                    maxLength={5000}
                                                                />
                                                                <div className="flex gap-2 mt-2">
                                                                    <button
                                                                        onClick={addBulkWords}
                                                                        disabled={!bulkAddWords.trim()}
                                                                        className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
                                                                    >
                                                                        Add Words
                                                                    </button>
                                                                    <span className="text-sm text-gray-600 dark:text-gray-300 self-center">
                                                                        {bulkAddWords.trim() ?
                                                                            `${bulkAddWords.split(',').map(w => w.trim()).filter(w => w.length > 0).length} words detected`
                                                                            : 'Paste comma-separated words'
                                                                        }
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        )}

                                                        {/* Words List */}
                                                        <div className="max-h-64 overflow-y-auto border rounded-md">
                                                            {wordListWords.length === 0 ? (
                                                                <p className="text-gray-500 dark:text-gray-400 text-center py-4">No words in this list yet.</p>
                                                            ) : (
                                                                <ul className="divide-y divide-gray-200 dark:divide-gray-700">
                                                                    {wordListWords.map((word) => (
                                                                        <li key={word.id} className="flex justify-between items-center px-4 py-3">
                                                                            <span className="text-gray-800 dark:text-gray-100">{word.word.toUpperCase()}</span>
                                                                            <button
                                                                                onClick={() => removeWord(word.id)}
                                                                                className="text-red-600 dark:text-red-400 hover:text-red-800 p-1"
                                                                                title="Remove word"
                                                                            >
                                                                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 011-1v1z" />
                                                                                </svg>
                                                                            </button>
                                                                        </li>
                                                                    ))}
                                                                </ul>
                                                            )}
                                                        </div>

                                                        <p className="text-sm text-gray-600 dark:text-gray-300 mt-2">
                                                            Total words: {wordListWords.length}
                                                        </p>
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <div>
                                                <h4 className="text-xl font-semibold text-gray-800 dark:text-gray-100 mb-4">
                                                    Images in &quot;{imageLists.find(l => l.folder === selectedList)?.name}&quot;
                                                </h4>

                                                {imageLists.find(l => l.folder === selectedList)?.is_user_created && (
                                                    <ShareListLink folder={selectedList} name={imageLists.find(l => l.folder === selectedList)?.name ?? ''} />
                                                )}

                                                {isLoading ? (
                                                    <div className="text-center py-4">
                                                        <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                                                        <p className="text-gray-600 dark:text-gray-300 mt-2">Loading images...</p>
                                                    </div>
                                                ) : (
                                                    <div>
                                                        {/* Images Grid */}
                                                        <div className="max-h-96 overflow-y-auto">
                                                            {imageListImages.length === 0 ? (
                                                                <p className="text-gray-500 dark:text-gray-400 text-center py-8">No images in this list yet.</p>
                                                            ) : (
                                                                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                                                                    {imageListImages.map((image) => (
                                                                        <div key={image.id} className="relative group border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
                                                                            <img
                                                                                src={image.image_path}
                                                                                alt={image.original_filename}
                                                                                className="w-full h-24 object-cover"
                                                                                loading="lazy"
                                                                            />
                                                                            <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-50 transition-all duration-200 flex items-center justify-center">
                                                                                <button
                                                                                    onClick={() => removeImage(image.id)}
                                                                                    className="opacity-0 group-hover:opacity-100 bg-red-600 text-white p-2 rounded-full hover:bg-red-700 transition-all duration-200"
                                                                                    title="Remove image"
                                                                                >
                                                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 011-1v1z" />
                                                                                    </svg>
                                                                                </button>
                                                                            </div>
                                                                            <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-75 text-white text-xs p-1 truncate">
                                                                                {image.original_filename}
                                                                            </div>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>

                                                        <p className="text-sm text-gray-600 dark:text-gray-300 mt-2">
                                                            Total images: {imageListImages.length}
                                                        </p>

                                                        <div className="mt-4 p-3 bg-yellow-50 dark:bg-yellow-950/40 border border-yellow-200 dark:border-yellow-800 rounded-md">
                                                            <p className="text-sm text-yellow-800 dark:text-yellow-200">
                                                                <strong>Warning:</strong> Removing images is permanent and cannot be undone. Make sure you want to delete these images before proceeding.
                                                            </p>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Create List Sub-section */}
                        {manageSubTab === 'create' && (
                            <div className="bg-white dark:bg-gray-800 rounded-lg p-4 sm:p-6 border border-gray-200 dark:border-gray-700">
                                <div className="text-center mb-6">
                                    <h4 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-2">Create New List</h4>
                                    <p className="text-gray-600 dark:text-gray-300">Create a new word list or image list for your games</p>
                                </div>

                                <div>
                                    <label className="block text-lg font-semibold text-gray-800 dark:text-gray-100 mb-2">
                                        List Type:
                                    </label>
                                    <div className="flex gap-4">
                                        <button
                                            onClick={() => setCreateListType('word')}
                                            className={`flex-1 px-4 py-3 rounded-lg font-semibold text-lg transition-colors ${createListType === 'word'
                                                ? 'bg-blue-600 text-white'
                                                : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                                }`}
                                        >
                                            📝 Word List
                                        </button>
                                        <button
                                            onClick={() => setCreateListType('image')}
                                            className={`flex-1 px-4 py-3 rounded-lg font-semibold text-lg transition-colors ${createListType === 'image'
                                                ? 'bg-green-600 text-white'
                                                : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                                }`}
                                        >
                                            🖼️ Image List
                                        </button>
                                    </div>
                                </div>

                                <div className="mt-6">
                                    <label className="block text-lg font-semibold text-gray-800 dark:text-gray-100 mb-2">
                                        List Name:
                                    </label>
                                    <input
                                        type="text"
                                        value={newListName}
                                        onChange={(e) => setNewListName(e.target.value)}
                                        placeholder={createListType === 'word' ? 'e.g., Custom Words' : 'e.g., Family Photos'}
                                        className="w-full px-4 py-3 rounded-lg border-2 border-gray-300 dark:border-gray-600 text-lg dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-500"
                                        maxLength={100}
                                    />
                                </div>

                                {createListType === 'word' && (
                                    <div className="mt-4">
                                        <label className="block text-lg font-semibold text-gray-800 dark:text-gray-100 mb-2">
                                            Words (comma-separated):
                                        </label>
                                        <textarea
                                            value={bulkWords}
                                            onChange={(e) => setBulkWords(e.target.value)}
                                            placeholder="e.g., apple, banana, cherry, dog, elephant"
                                            className="w-full px-4 py-3 rounded-lg border-2 border-gray-300 dark:border-gray-600 text-lg dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-500"
                                            rows={4}
                                            maxLength={10000}
                                        />
                                        <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
                                            Paste or type words separated by commas. Extra spaces will be automatically removed.
                                        </p>
                                    </div>
                                )}


                                <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg">
                                    <p className="text-sm text-blue-800 dark:text-blue-200">
                                        <strong>Note:</strong> {createListType === 'word'
                                            ? 'Add words now (comma-separated) or add them later in the "Manage Lists" tab.'
                                            : 'You can upload images to this list after creation in the "Upload Images" tab.'
                                        }
                                    </p>
                                </div>

                                <button
                                    onClick={createNewList}
                                    disabled={!newListName.trim() || isCreating}
                                    className={`px-8 py-4 rounded-lg font-semibold text-xl transition-colors mt-6 ${newListName.trim() && !isCreating
                                        ? 'bg-purple-600 text-white hover:bg-purple-700'
                                        : 'bg-gray-300 dark:bg-gray-600 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                                        }`}
                                >
                                    {isCreating ? 'Creating...' : `Create ${createListType === 'word' ? 'Word' : 'Image'} List`}
                                </button>
                            </div>
                        )}

                        {/* Upload Images Sub-section */}
                        {manageSubTab === 'upload' && (
                            <div className="bg-white dark:bg-gray-800 rounded-lg p-4 sm:p-6 border border-gray-200 dark:border-gray-700 flex flex-col gap-5">
                                {linkedList ? (
                                    <div className="text-center">
                                        <h4 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-1">📷 Add photos</h4>
                                        <p className="text-lg text-gray-600 dark:text-gray-300">
                                            to <span className="font-semibold text-gray-900 dark:text-white">{linkedListName || 'this list'}</span>
                                        </p>
                                        <button
                                            onClick={() => {
                                                setLinkedList('');
                                                window.history.replaceState(null, '', '/codenames');
                                            }}
                                            className="mt-2 text-sm text-blue-600 dark:text-blue-400 underline"
                                        >
                                            Choose a different list
                                        </button>
                                    </div>
                                ) : (
                                    <>
                                        <div className="text-center">
                                            <h4 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-1">Upload Your Own Images</h4>
                                            <p className="text-gray-600 dark:text-gray-300">Create custom image sets for your Codenames games</p>
                                        </div>

                                        <div>
                                            <label className="block text-lg font-semibold text-gray-800 dark:text-gray-100 mb-2">
                                                Upload Mode:
                                            </label>
                                            <div className="flex gap-2 sm:gap-4">
                                                <button
                                                    onClick={() => setUploadMode('new')}
                                                    className={`flex-1 px-3 sm:px-4 py-3 rounded-lg font-semibold text-base sm:text-lg transition-colors ${uploadMode === 'new'
                                                        ? 'bg-green-600 text-white'
                                                        : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                                        }`}
                                                >
                                                    New Group
                                                </button>
                                                <button
                                                    onClick={() => setUploadMode('existing')}
                                                    className={`flex-1 px-3 sm:px-4 py-3 rounded-lg font-semibold text-base sm:text-lg transition-colors ${uploadMode === 'existing'
                                                        ? 'bg-blue-600 text-white'
                                                        : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-500'
                                                        }`}
                                                >
                                                    Existing Group
                                                </button>
                                            </div>
                                        </div>

                                        {uploadMode === 'new' && (
                                            <div>
                                                <label className="block text-lg font-semibold text-gray-800 dark:text-gray-100 mb-2">
                                                    New Group Name:
                                                </label>
                                                <input
                                                    type="text"
                                                    value={groupName}
                                                    onChange={(e) => setGroupName(e.target.value)}
                                                    placeholder="e.g., Family Vacation 2024"
                                                    className="w-full px-4 py-3 rounded-lg border-2 border-gray-300 dark:border-gray-600 text-lg dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-500"
                                                    maxLength={100}
                                                />
                                            </div>
                                        )}

                                        {uploadMode === 'existing' && (
                                            <div>
                                                <label className="block text-lg font-semibold text-gray-800 dark:text-gray-100 mb-2">
                                                    Select Existing Group:
                                                </label>
                                                <select
                                                    value={selectedGroupId}
                                                    onChange={(e) => setSelectedGroupId(e.target.value)}
                                                    className="w-full px-4 py-3 rounded-lg border-2 border-gray-300 dark:border-gray-600 text-lg dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-500"
                                                >
                                                    <option value="">Choose an existing group...</option>
                                                    {imageLists
                                                        .filter(group => group.is_user_created)
                                                        .map((group) => (
                                                            <option key={group.folder} value={group.folder}>
                                                                {group.name}
                                                            </option>
                                                        ))}
                                                </select>
                                                {imageLists.filter(group => group.is_user_created).length === 0 && (
                                                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                                                        No custom groups yet. Create a new group first!
                                                    </p>
                                                )}
                                                {selectedGroupId && (
                                                    <div className="mt-3">
                                                        <ShareListLink folder={selectedGroupId} name={imageLists.find(l => l.folder === selectedGroupId)?.name ?? ''} />
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </>
                                )}

                                <div>
                                    <input
                                        id="file-upload"
                                        type="file"
                                        multiple
                                        accept="image/*"
                                        onChange={handleFileSelect}
                                        className="hidden"
                                    />
                                    <label
                                        htmlFor="file-upload"
                                        className="flex flex-col items-center justify-center gap-1 w-full px-4 py-8 rounded-xl border-2 border-dashed border-blue-400 dark:border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200 cursor-pointer active:scale-[0.99] transition-transform select-none"
                                    >
                                        <span className="text-4xl">📷</span>
                                        <span className="text-xl font-bold">
                                            {selectedFiles.length > 0 ? `${selectedFiles.length} photo${selectedFiles.length === 1 ? '' : 's'} chosen` : 'Choose photos'}
                                        </span>
                                        <span className="text-sm opacity-80 text-center">
                                            {selectedFiles.length > 0 ? 'Tap to pick again' : 'Pick as many as you like from your camera roll'}
                                        </span>
                                    </label>
                                </div>

                                {selectedFiles.length > 0 && (
                                    <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                                        <h4 className="font-semibold text-blue-800 dark:text-blue-200 mb-2">
                                            Selected Files ({selectedFiles.length})
                                        </h4>
                                        <div className="max-h-32 overflow-y-auto">
                                            <ul className="text-sm text-blue-700 dark:text-blue-300 space-y-1">
                                                {selectedFiles.map((file, index) => {
                                                    const sizeMB = file.size / 1024 / 1024;
                                                    return (
                                                        <li key={index} className="flex justify-between items-center">
                                                            <span className="truncate mr-2">{file.name}</span>
                                                            <span className="text-xs shrink-0">{sizeMB.toFixed(1)} MB</span>
                                                        </li>
                                                    );
                                                })}
                                            </ul>
                                        </div>
                                    </div>
                                )}

                                {uploadProgress && (
                                    <div className={`p-4 rounded-lg ${(uploadProgress.includes('Success') || uploadProgress.startsWith('Added'))
                                        ? 'bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800'
                                        : uploadProgress.includes('Error')
                                            ? 'bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800'
                                            : 'bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800'
                                        }`}>
                                        <p className={`font-semibold ${(uploadProgress.includes('Success') || uploadProgress.startsWith('Added'))
                                            ? 'text-green-800 dark:text-green-200'
                                            : uploadProgress.includes('Error')
                                                ? 'text-red-800 dark:text-red-200'
                                                : 'text-blue-800 dark:text-blue-200'
                                            }`}>
                                            {uploadProgress}
                                        </p>
                                    </div>
                                )}

                                <button
                                    onClick={handleUpload}
                                    disabled={!canUpload || isUploading}
                                    className={`w-full px-8 py-4 rounded-lg font-semibold text-xl transition-colors ${canUpload && !isUploading
                                        ? 'bg-green-600 text-white hover:bg-green-700'
                                        : 'bg-gray-300 dark:bg-gray-600 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                                        }`}
                                >
                                    {isUploading ? 'Uploading…' : selectedFiles.length > 0 ? `Upload ${selectedFiles.length} Photo${selectedFiles.length === 1 ? '' : 's'}` : 'Upload Photos'}
                                </button>

                                <div className="text-sm text-gray-600 dark:text-gray-300 bg-yellow-50 dark:bg-yellow-950/40 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
                                    <strong>Note:</strong> Uploaded images will be available for all players to use in their games.
                                    Make sure you have permission to share these images.
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </main>
    );
}
