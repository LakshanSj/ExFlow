import { useEffect, useState, useMemo } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Search,
  Check,
  Tag,
  Clock,
  Image as ImageIcon,
  Gift,
  QrCode,
  Upload,
  Building2,
  LayoutGrid,
  List,
  Eye,
  X,
  Phone,
  Mail,
  Globe,
} from 'lucide-react';
import {
  supabase,
  type Store,
  type Category,
  type Exhibition,
  type Promotion,
  type Profile,
  type NavigationNode,
} from '../../lib/supabase';
import { AdminTable } from '../../components/admin/AdminTable';
import { AdminModal } from '../../components/admin/AdminModal';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { useAuth } from '../../contexts/AuthContext';
import { useExhibition } from '../../contexts/ExhibitionContext';
import { FormMapPicker } from '../../components/admin/FormMapPicker';
import { QrCodeModal } from '../../components/admin/QrCodeModal';
import { formatStoreHours } from '../../utils/storeHours';
import { KmlImportModal } from '../../components/admin/KmlImportModal';
import { type QrCalibrateTarget } from '../../utils/qrCodeGenerator';
import { extractBlocksFromNodes, matchStoreToBlock, parseBlockAndFloor, formatBlockAndFloor, getBlockFloorOptions, type BlockEntity } from '../../utils/blocks';
import { scopeNodesForExhibition } from '../../services/visitorExhibitionService';

export function AdminStoresPage() {
  const { user, profile } = useAuth();
  const { selectedExhibitionId, selectedExhibition } = useExhibition();
  const [stores, setStores] = useState<Store[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [exhibitions, setExhibitions] = useState<Exhibition[]>([]);
  const [storeAdmins, setStoreAdmins] = useState<Profile[]>([]);
  const [existingNodes, setExistingNodes] = useState<NavigationNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [sortBy, setSortBy] = useState<'name-asc' | 'name-desc' | 'floor'>('name-asc');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [inspectedStore, setInspectedStore] = useState<Store | null>(null);

  // Dynamic exhibition building blocks from navigation nodes (KML / blocks panel)
  const realBlocks: BlockEntity[] = useMemo(() => {
    return extractBlocksFromNodes(existingNodes);
  }, [existingNodes]);

  // Multi-selection state
  const [selectedStoreIds, setSelectedStoreIds] = useState<Set<string>>(new Set());
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [isKmlModalOpen, setIsKmlModalOpen] = useState(false);
  const [isSettingHours, setIsSettingHours] = useState(false);

  // Modal states
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [currentStore, setCurrentStore] = useState<Partial<Store> | null>(null);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [hasAutoOpened, setHasAutoOpened] = useState(false);

  // Tab state inside modal
  const [activeModalTab, setActiveModalTab] = useState<'details' | 'promotions'>('details');

  // Sub-resource states (linked to current edited store)
  const [promotions, setPromotions] = useState<Promotion[]>([]);

  // Form inputs for new sub-resources
  const [promoTitle, setPromoTitle] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoBanner, setPromoBanner] = useState('');
  const [promoStart, setPromoStart] = useState('');
  const [promoEnd, setPromoEnd] = useState('');
  const [editingPromoId, setEditingPromoId] = useState<string | null>(null);

  // QR Code State
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [qrTarget, setQrTarget] = useState<QrCalibrateTarget | null>(null);

  // Category Management & Inline Creation State
  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);
  const [showInlineCatForm, setShowInlineCatForm] = useState(false);
  const [inlineCatName, setInlineCatName] = useState('');
  const [inlineCatColor, setInlineCatColor] = useState('#E9411B');
  const [savingInlineCat, setSavingInlineCat] = useState(false);
  const [inlineCatError, setInlineCatError] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catFormName, setCatFormName] = useState('');
  const [catFormColor, setCatFormColor] = useState('#6366f1');
  const [savingCat, setSavingCat] = useState(false);
  const [catFormError, setCatFormError] = useState('');

  const handleCreateInlineCategory = async () => {
    const name = inlineCatName.trim();
    if (!name) {
      setInlineCatError('Category name is required.');
      return;
    }
    setSavingInlineCat(true);
    setInlineCatError('');
    try {
      const targetExhibitionId = currentStore?.exhibition_id || selectedExhibitionId || null;
      const { data, error } = await supabase
        .from('categories')
        .insert({
          name,
          color: inlineCatColor || '#E9411B',
          icon: 'Tag',
          exhibition_id: targetExhibitionId,
        })
        .select('*')
        .single();
      if (error) throw error;
      if (data) {
        const created = data as Category;
        setCategories((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
        setCurrentStore((prev) => (prev ? { ...prev, category_id: created.id } : prev));
      }
      setInlineCatName('');
      setShowInlineCatForm(false);
    } catch (err) {
      setInlineCatError(err instanceof Error ? err.message : 'Failed to create category.');
    } finally {
      setSavingInlineCat(false);
    }
  };

  const handleSaveCategoryFromModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = catFormName.trim();
    if (!name) {
      setCatFormError('Category name is required.');
      return;
    }
    setSavingCat(true);
    setCatFormError('');
    try {
      if (editingCatId) {
        const { data, error } = await supabase
          .from('categories')
          .update({ name, color: catFormColor || '#6366f1' })
          .eq('id', editingCatId)
          .select('*')
          .single();
        if (error) throw error;
        if (data) {
          const updated = data as Category;
          setCategories((prev) =>
            prev.map((c) => (c.id === editingCatId ? updated : c)).sort((a, b) => a.name.localeCompare(b.name))
          );
        }
      } else {
        const { data, error } = await supabase
          .from('categories')
          .insert({
            name,
            color: catFormColor || '#6366f1',
            icon: 'Tag',
            exhibition_id: selectedExhibitionId || null,
          })
          .select('*')
          .single();
        if (error) throw error;
        if (data) {
          const created = data as Category;
          setCategories((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
        }
      }
      setEditingCatId(null);
      setCatFormName('');
      setCatFormColor('#6366f1');
    } catch (err) {
      setCatFormError(err instanceof Error ? err.message : 'Failed to save category.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategoryFromModal = async (cat: Category) => {
    if (!window.confirm(`Delete category "${cat.name}"? Exhibitors using it will become uncategorized.`)) {
      return;
    }
    try {
      const { error } = await supabase.from('categories').delete().eq('id', cat.id);
      if (error) throw error;
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      if (selectedCategoryFilter === cat.id) setSelectedCategoryFilter('');
      await fetchStores();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleOpenQrCode = (store: Store) => {
    const lat = store.latitude ?? 6.535472;
    const lng = store.longitude ?? 80.401000;
    const catName = categories.find((c) => c.id === store.category_id)?.name || null;

    setQrTarget({
      id: store.id,
      name: store.name,
      type: 'store',
      latitude: Number(lat),
      longitude: Number(lng),
      floor: store.floor || '1',
      category: catName,
    });
    setIsQrModalOpen(true);
  };


  useEffect(() => {
    if (user) {
      loadDependencies();
    }
  }, [user, profile?.role, selectedExhibitionId]);

  async function loadDependencies() {
    if (!selectedExhibitionId && profile?.role !== 'store_admin') {
      setCategories([]);
      setExhibitions([]);
      setStoreAdmins([]);
      setExistingNodes([]);
      setStores([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const catQuery = selectedExhibitionId
        ? supabase
            .from('categories')
            .select('*')
            .eq('exhibition_id', selectedExhibitionId)
            .order('name')
        : supabase.from('categories').select('*').order('name');

      const [categoriesRes, exhibitionsRes, storeAdminsRes, nodesRes] = await Promise.all([
        catQuery,
        selectedExhibitionId
          ? supabase.from('exhibitions').select('*').eq('id', selectedExhibitionId).order('title')
          : supabase.from('exhibitions').select('*').order('title'),
        supabase.from('profiles').select('*').eq('role', 'store_admin').order('name'),
        supabase.from('navigation_nodes').select('*'),
      ]);

      setCategories(categoriesRes.data || []);
      setExhibitions(exhibitionsRes.data || []);
      setStoreAdmins(storeAdminsRes.data || []);

      const loadedStores = await fetchStores();
      if (selectedExhibition) {
        const storeIds = new Set(loadedStores.map((s) => s.id));
        const { nodes: scopedNodes } = scopeNodesForExhibition(
          (nodesRes.data || []) as NavigationNode[],
          [],
          selectedExhibition,
          storeIds
        );
        setExistingNodes(scopedNodes);
      } else {
        setExistingNodes(nodesRes.data || []);
      }

      // Auto-upgrade any legacy 18:00 or missing stall hours to 09:00 - 21:00 (9:00 PM)
      if (profile?.role === 'admin' && selectedExhibitionId) {
        try {
          await supabase
            .from('stores')
            .update({
              opening_time: '09:00:00',
              closing_time: '21:00:00',
              updated_at: new Date().toISOString(),
            })
            .eq('exhibition_id', selectedExhibitionId)
            .or('closing_time.eq.18:00:00,closing_time.is.null');
        } catch (syncErr) {
          console.warn('Auto-upgrading store hours notice:', syncErr);
        }
      }
    } catch (err) {
      console.error('Error loading store page dependencies:', err);
    } finally {
      setLoading(false);
    }
  }

  async function fetchStores(): Promise<Store[]> {
    try {
      if (!selectedExhibitionId && profile?.role !== 'store_admin') {
        setStores([]);
        return [];
      }

      let query = supabase
        .from('stores')
        .select(`
          *,
          categories:category_id (id, name, color),
          exhibitions:exhibition_id (id, title)
        `);

      if (selectedExhibitionId) {
        query = query.eq('exhibition_id', selectedExhibitionId);
      } else if (profile?.role === 'store_admin' && user?.id) {
        query = query.eq('store_admin_id', user.id);
      }

      const { data, error } = await query.order('created_at', { ascending: false });

      if (error) throw error;
      const storesList = (data || []) as Store[];
      setStores(storesList);

      // If store_admin, automatically open the edit page for their assigned store
      if (profile?.role === 'store_admin' && storesList.length > 0 && !hasAutoOpened) {
        setHasAutoOpened(true);
        handleOpenEdit(storesList[0]);
      }
      return storesList;
    } catch (err) {
      console.error('Error fetching stores:', err);
      return [];
    }
  }

  // Load promotions for the selected store when editing
  async function loadStoreSubResources(storeId: string) {
    try {
      const promosRes = await supabase
        .from('promotions')
        .select('*')
        .eq('store_id', storeId)
        .order('created_at', { ascending: false });
      setPromotions(promosRes.data || []);
    } catch (err) {
      console.error('Error fetching store promotions:', err);
    }
  }

  // Helper function to upload image file to Supabase storage public bucket 'store-assets'
  const uploadImage = async (file: File): Promise<string> => {
    const fileExt = file.name.split('.').pop();
    const fileName = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`;
    // Store assets will be in root of the bucket for ease of access
    const filePath = `${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('store-assets')
      .upload(filePath, file);

    if (uploadError) {
      throw uploadError;
    }

    const { data } = supabase.storage
      .from('store-assets')
      .getPublicUrl(filePath);

    return data.publicUrl;
  };

  const handleOpenAdd = () => {
    const defaultBlock = realBlocks[0];
    const defaultFloor = defaultBlock
      ? (defaultBlock.floors?.[0] || 'Ground Floor')
      : 'Ground Floor';
    setCurrentStore({
      name: '',
      description: '',
      logo_url: '',
      category_id: categories[0]?.id || '',
      exhibition_id: selectedExhibitionId || exhibitions[0]?.id || '',
      floor: defaultBlock ? formatBlockAndFloor(defaultBlock.name, defaultFloor) : 'Ground Floor',
      block_node_id: defaultBlock?.id || null,
      opening_time: '09:00:00',
      closing_time: '21:00:00',
      latitude: defaultBlock?.latitude ?? 6.535472,
      longitude: defaultBlock?.longitude ?? 80.401000,
      phone: '',
      email: '',
      website: '',
      is_active: true,
    });
    setFormError('');
    setActiveModalTab('details');
    setPromotions([]);
    setIsFormModalOpen(true);
  };

  const handleOpenEdit = (store: Store) => {
    setCurrentStore(store);
    setFormError('');
    setActiveModalTab('details');
    loadStoreSubResources(store.id);
    setIsFormModalOpen(true);
  };

  const handleOpenDelete = (store: Store) => {
    setCurrentStore(store);
    setIsDeleteModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStore || !user) return;
    if (!currentStore.name) {
      setFormError('Store name is required');
      return;
    }

    try {
      setSubmitting(true);
      setFormError('');

      const payload = {
        name: currentStore.name,
        description: currentStore.description || null,
        logo_url: currentStore.logo_url || null,
        category_id: currentStore.category_id || null,
        exhibition_id: currentStore.exhibition_id || selectedExhibitionId || null,
        floor: currentStore.floor || null,
        opening_time: currentStore.opening_time || null,
        closing_time: currentStore.closing_time || null,
        latitude: currentStore.latitude ? Number(currentStore.latitude) : null,
        longitude: currentStore.longitude ? Number(currentStore.longitude) : null,
        phone: currentStore.phone || null,
        email: currentStore.email || null,
        website: currentStore.website || null,
        is_active: !!currentStore.is_active,
        store_admin_id: profile?.role === 'admin'
          ? (currentStore.store_admin_id ?? null)
          : null,
        created_by: currentStore.created_by || user.id,
      };

      if (currentStore.id) {
        // Update
        const { error } = await supabase
          .from('stores')
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq('id', currentStore.id);
        if (error) throw error;
      } else {
        // Insert
        const { error } = await supabase
          .from('stores')
          .insert(payload);
        if (error) throw error;
      }

      setIsFormModalOpen(false);
      fetchStores();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : (err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string')
            ? (err as { message: string }).message
            : 'Operation failed';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleSelectStore = (id: string) => {
    setSelectedStoreIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleSelectAllStores = () => {
    if (filteredStores.length === 0) return;
    const allSelected = filteredStores.every(s => selectedStoreIds.has(s.id));
    if (allSelected) {
      setSelectedStoreIds(new Set());
    } else {
      setSelectedStoreIds(new Set(filteredStores.map(s => s.id)));
    }
  };

  const executeBulkDeleteStores = async () => {
    if (selectedStoreIds.size === 0) return;
    try {
      setIsBulkDeleting(true);
      const storeIds = Array.from(selectedStoreIds);

      // 1. Delete linked navigation nodes and edges
      const { data: linkedNodes } = await supabase
        .from('navigation_nodes')
        .select('id')
        .in('store_id', storeIds);

      if (linkedNodes && linkedNodes.length > 0) {
        const nodeIds = linkedNodes.map(n => n.id);
        await supabase.from('navigation_edges').delete().in('from_node_id', nodeIds);
        await supabase.from('navigation_edges').delete().in('to_node_id', nodeIds);
        await supabase.from('navigation_nodes').delete().in('id', nodeIds);
      }

      // 2. Delete gallery images & promotions
      await supabase.from('store_images').delete().in('store_id', storeIds);
      await supabase.from('promotions').delete().in('store_id', storeIds);

      // 3. Delete stores
      const { error } = await supabase.from('stores').delete().in('id', storeIds);
      if (error) throw error;

      setSelectedStoreIds(new Set());
      setIsBulkDeleteModalOpen(false);
      await fetchStores();
      await loadDependencies();
    } catch (err: any) {
      console.error('Failed to delete stores:', err);
      alert('Failed to delete stores: ' + (err?.message || 'Unknown error'));
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleSetAllStoresDefaultHours = async () => {
    if (!window.confirm('Set all stalls/stores to default operating hours: 9:00 AM – 9:00 PM (21:00)?')) {
      return;
    }
    try {
      setIsSettingHours(true);
      const { data, error } = await supabase
        .from('stores')
        .update({
          opening_time: '09:00:00',
          closing_time: '21:00:00',
          updated_at: new Date().toISOString(),
        })
        .neq('id', '00000000-0000-0000-0000-000000000000')
        .select('id');

      if (error) throw error;
      alert(`Success! Updated ${data?.length ?? 0} stalls to 9:00 AM – 9:00 PM (21:00).`);
      await fetchStores();
    } catch (err: any) {
      console.error('Failed to set store hours:', err);
      alert('Failed to set store hours: ' + (err?.message || 'Unknown error'));
    } finally {
      setIsSettingHours(false);
    }
  };

  const handleSetSelectedStoresDefaultHours = async () => {
    if (selectedStoreIds.size === 0) return;
    if (!window.confirm(`Set selected ${selectedStoreIds.size} stalls to 9:00 AM – 9:00 PM (21:00)?`)) {
      return;
    }
    try {
      setIsSettingHours(true);
      const ids = Array.from(selectedStoreIds);
      const { data, error } = await supabase
        .from('stores')
        .update({
          opening_time: '09:00:00',
          closing_time: '21:00:00',
          updated_at: new Date().toISOString(),
        })
        .in('id', ids)
        .select('id');

      if (error) throw error;
      alert(`Success! Updated ${data?.length ?? 0} selected stalls to 9:00 AM – 9:00 PM (21:00).`);
      setSelectedStoreIds(new Set());
      await fetchStores();
    } catch (err: any) {
      console.error('Failed to set store hours:', err);
      alert('Failed to set store hours: ' + (err?.message || 'Unknown error'));
    } finally {
      setIsSettingHours(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!currentStore?.id) return;

    try {
      setSubmitting(true);
      // Clean up linked navigation nodes and edges
      const { data: linkedNodes } = await supabase
        .from('navigation_nodes')
        .select('id')
        .eq('store_id', currentStore.id);

      if (linkedNodes && linkedNodes.length > 0) {
        const nodeIds = linkedNodes.map(n => n.id);
        await supabase.from('navigation_edges').delete().in('from_node_id', nodeIds);
        await supabase.from('navigation_edges').delete().in('to_node_id', nodeIds);
        await supabase.from('navigation_nodes').delete().in('id', nodeIds);
      }

      await supabase.from('store_images').delete().eq('store_id', currentStore.id);
      await supabase.from('promotions').delete().eq('store_id', currentStore.id);

      const { error } = await supabase
        .from('stores')
        .delete()
        .eq('id', currentStore.id);
      if (error) throw error;
      setIsDeleteModalOpen(false);
      fetchStores();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setSubmitting(false);
    }
  };

  // --- SUB-RESOURCES INLINE ACTIONS ---

  const handleSavePromotion = async () => {
    if (!currentStore?.id || !promoTitle.trim()) return;
    try {
      const payload = {
        store_id: currentStore.id,
        title: promoTitle.trim(),
        description: promoDesc.trim() || null,
        discount_code: promoCode.trim() || null,
        banner_url: promoBanner.trim() || null,
        start_date: promoStart || null,
        end_date: promoEnd || null,
        is_active: true,
      };

      if (editingPromoId) {
        const { error } = await supabase
          .from('promotions')
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq('id', editingPromoId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('promotions')
          .insert(payload);
        if (error) throw error;
      }

      // Reset promo fields
      setPromoTitle('');
      setPromoDesc('');
      setPromoCode('');
      setPromoBanner('');
      setPromoStart('');
      setPromoEnd('');
      setEditingPromoId(null);

      loadStoreSubResources(currentStore.id);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not save promotion');
    }
  };

  const handleStartEditPromotion = (promo: Promotion) => {
    setEditingPromoId(promo.id);
    setPromoTitle(promo.title || '');
    setPromoDesc(promo.description || '');
    setPromoCode(promo.discount_code || '');
    setPromoBanner(promo.banner_url || '');
    setPromoStart(promo.start_date || '');
    setPromoEnd(promo.end_date || '');
  };

  const handleCancelEditPromotion = () => {
    setEditingPromoId(null);
    setPromoTitle('');
    setPromoDesc('');
    setPromoCode('');
    setPromoBanner('');
    setPromoStart('');
    setPromoEnd('');
  };


  const handleDeletePromotion = async (promoId: string) => {
    try {
      const { error } = await supabase
        .from('promotions')
        .delete()
        .eq('id', promoId);
      if (error) throw error;
      if (currentStore?.id) {
        loadStoreSubResources(currentStore.id);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not delete promotion');
    }
  };

  const filteredStores = useMemo(() => {
    const list = stores.filter((st) => {
      const matchesSearch =
        st.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (st.description && st.description.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesCategory =
        !selectedCategoryFilter || st.category_id === selectedCategoryFilter;

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && st.is_active) ||
        (statusFilter === 'inactive' && !st.is_active);

      return matchesSearch && matchesCategory && matchesStatus;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name-desc') return b.name.localeCompare(a.name);
      if (sortBy === 'floor') return (a.floor || '1').localeCompare(b.floor || '1');
      return a.name.localeCompare(b.name);
    });
  }, [stores, searchQuery, selectedCategoryFilter, statusFilter, sortBy]);

  const handleToggleStoreActive = async (store: Store) => {
    try {
      const next = !store.is_active;
      const { error } = await supabase
        .from('stores')
        .update({ is_active: next, updated_at: new Date().toISOString() })
        .eq('id', store.id);
      if (error) throw error;
      setStores((prev) => prev.map((s) => (s.id === store.id ? { ...s, is_active: next } : s)));
      if (inspectedStore?.id === store.id) {
        setInspectedStore({ ...inspectedStore, is_active: next });
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update visibility');
    }
  };

  const columns = [
    {
      key: 'select',
      label: (
        <input
          type="checkbox"
          checked={filteredStores.length > 0 && filteredStores.every((s) => selectedStoreIds.has(s.id))}
          onChange={handleToggleSelectAllStores}
          title="Select All Stores"
          style={{ cursor: 'pointer', transform: 'scale(1.15)', margin: 0 }}
        />
      ),
      width: '38px',
      render: (row: Store) => (
        <input
          type="checkbox"
          checked={selectedStoreIds.has(row.id)}
          onChange={() => handleToggleSelectStore(row.id)}
          style={{ cursor: 'pointer', transform: 'scale(1.1)', margin: 0 }}
        />
      ),
    },
    {
      key: 'name',
      label: 'Store / Booth',
      render: (row: Store) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {row.logo_url ? (
            <img
              src={row.logo_url}
              alt={row.name}
              style={{ width: 32, height: 32, borderRadius: '6px', objectFit: 'cover' }}
            />
          ) : (
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: '6px',
                background: 'var(--color-surface2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.8rem',
                fontWeight: 700,
              }}
            >
              {row.name[0]}
            </div>
          )}
          <div>
            <div style={{ fontWeight: 600 }}>{row.name}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--color-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.1rem' }}>
              <span>Floor: {row.floor || '1'}</span>
              {(() => {
                const blk = matchStoreToBlock(row, realBlocks);
                if (!blk) return null;
                return (
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      color: blk.color,
                      background: `${blk.color}18`,
                      border: `1px solid ${blk.color}40`,
                      padding: '0.05rem 0.35rem',
                      borderRadius: '4px',
                    }}
                  >
                    {blk.name}
                  </span>
                );
              })()}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      label: 'Category',
      render: (row: Store) => {
        const cat = row.categories;
        return cat ? (
          <span
            className="badge"
            style={{
              background: `${cat.color || 'var(--color-primary)'}15`,
              color: cat.color || 'var(--color-primary-h)',
              borderColor: `${cat.color || 'var(--color-primary)'}30`,
            }}
          >
            <Tag size={12} style={{ marginRight: 2 }} />
            {cat.name}
          </span>
        ) : (
          <span style={{ color: 'var(--color-muted)', fontSize: '0.8rem' }}>None</span>
        );
      },
    },
    {
      key: 'exhibition',
      label: 'Exhibition Event',
      render: (row: Store) => (
        <span style={{ fontSize: '0.85rem' }}>
          {row.exhibitions?.title || <span style={{ color: 'var(--color-muted)' }}>Standalone / None</span>}
        </span>
      ),
    },
    {
      key: 'hours',
      label: 'Hours',
      render: (row: Store) => (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.8rem' }}>
          <Clock size={12} className="text-muted" />
          {formatStoreHours(row.opening_time, row.closing_time)}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      width: '100px',
      render: (row: Store) => (
        <span className={`badge ${row.is_active ? 'badge-success' : 'badge-inactive'}`}>
          {row.is_active ? 'Active' : 'Disabled'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      width: '120px',
      render: (row: Store) => (
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            className="btn btn-ghost btn-sm btn-icon"
            onClick={() => setInspectedStore(row)}
            title="Inspect exhibitor profile"
          >
            <Eye size={14} />
          </button>
          <button
            className="btn btn-ghost btn-sm btn-icon"
            onClick={() => handleOpenQrCode(row)}
            title="Download / Print indoor location calibration QR code"
            style={{ color: '#38bdf8' }}
          >
            <QrCode size={14} />
          </button>
          <button
            className="btn btn-ghost btn-sm btn-icon"
            onClick={() => handleOpenEdit(row)}
            title="Edit store details, gallery, and promotions"
          >
            <Edit2 size={14} />
          </button>
          {profile?.role !== 'store_admin' && (
            <button
              className="btn btn-danger btn-sm btn-icon"
              onClick={() => handleOpenDelete(row)}
              title="Delete store"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <main className="admin-page">
      <AdminPageHeader
        title={profile?.role === 'store_admin' ? 'My Exhibitor Stall' : 'Exhibitors & Stalls'}
        subtitle={
          profile?.role === 'store_admin'
            ? 'Manage your stall profile, gallery, hours, and promotions'
            : 'Manage exhibitors, booth assignments, visibility, QR codes, and promotions'
        }
        actions={
          profile?.role !== 'store_admin' ? (
            <>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setEditingCatId(null);
                  setCatFormName('');
                  setCatFormColor('#6366f1');
                  setCatFormError('');
                  setIsCategoriesModalOpen(true);
                }}
                title="Create, edit, or delete exhibitor categories"
              >
                <Tag size={14} />
                <span>Categories ({categories.length})</span>
              </button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={handleSetAllStoresDefaultHours}
                disabled={isSettingHours}
                title="Set all stalls to default operating hours: 9:00 AM – 9:00 PM (21:00)"
              >
                {isSettingHours ? <span className="spinner" /> : <Clock size={14} />}
                <span>Set All 9 AM – 9 PM</span>
              </button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setIsKmlModalOpen(true)}
                title="Import stalls & booths from Google Earth (.kml)"
              >
                <Upload size={14} />
                <span>Import KML</span>
              </button>
              <button className="btn btn-primary btn-sm" onClick={handleOpenAdd}>
                <Plus size={14} />
                Add Exhibitor
              </button>
            </>
          ) : undefined
        }
      />

      {/* Toolbar */}
      <section className="data-table-wrap">
        <div className="data-table-toolbar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', flex: 1, minWidth: '240px', alignItems: 'center' }}>
            <div style={{ position: 'relative', minWidth: '210px', flex: '1 1 210px', maxWidth: '300px' }}>
              <Search size={15} style={{ position: 'absolute', left: '0.7rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--admin-text-muted)' }} />
              <input
                type="text"
                placeholder="Search exhibitors or booths..."
                className="form-input"
                style={{ paddingLeft: '2.1rem' }}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              className="form-input"
              style={{ width: 'auto', minWidth: '150px' }}
              value={selectedCategoryFilter}
              onChange={(e) => setSelectedCategoryFilter(e.target.value)}
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              className="form-input"
              style={{ width: 'auto', minWidth: '125px' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
            >
              <option value="all">All Status</option>
              <option value="active">Active Only</option>
              <option value="inactive">Hidden Only</option>
            </select>

            <select
              className="form-input"
              style={{ width: 'auto', minWidth: '130px' }}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'name-asc' | 'name-desc' | 'floor')}
            >
              <option value="name-asc">Sort: Name A–Z</option>
              <option value="name-desc">Sort: Name Z–A</option>
              <option value="floor">Sort: Floor</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span className="admin-badge admin-badge-slate">
              {filteredStores.length} exhibitors
            </span>

            <div style={{ display: 'inline-flex', border: '1px solid var(--admin-border-strong)', borderRadius: '0.5rem', overflow: 'hidden' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setViewMode('table')}
                title="Table view"
                style={{
                  borderRadius: 0,
                  border: 'none',
                  background: viewMode === 'table' ? 'var(--admin-primary)' : 'var(--admin-surface)',
                  color: viewMode === 'table' ? '#fff' : 'var(--admin-text-secondary)',
                }}
              >
                <List size={14} />
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setViewMode('grid')}
                title="Grid view"
                style={{
                  borderRadius: 0,
                  border: 'none',
                  background: viewMode === 'grid' ? 'var(--admin-primary)' : 'var(--admin-surface)',
                  color: viewMode === 'grid' ? '#fff' : 'var(--admin-text-secondary)',
                }}
              >
                <LayoutGrid size={14} />
              </button>
            </div>

            {filteredStores.length > 0 && (
              <button
                type="button"
                className={`btn btn-sm ${filteredStores.every(s => selectedStoreIds.has(s.id)) ? 'btn-primary' : 'btn-ghost'}`}
                onClick={handleToggleSelectAllStores}
                disabled={isBulkDeleting}
                style={{ fontSize: '0.8rem', fontWeight: 600 }}
              >
                {filteredStores.every(s => selectedStoreIds.has(s.id)) ? 'Deselect All' : `Select All (${filteredStores.length})`}
              </button>
            )}

            {selectedStoreIds.size > 0 && (
              <>
                <span style={{
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  padding: '0.2rem 0.6rem',
                  borderRadius: '6px',
                  background: 'rgba(239, 68, 68, 0.12)',
                  color: '#ef4444',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                }}>
                  {selectedStoreIds.size} selected
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleSetSelectedStoresDefaultHours}
                  disabled={isSettingHours}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    color: '#10b981',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    background: 'rgba(16, 185, 129, 0.08)',
                  }}
                >
                  <Clock size={14} />
                  <span>Set Hours (9 AM – 9 PM)</span>
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => setIsBulkDeleteModalOpen(true)}
                  disabled={isBulkDeleting}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  <Trash2 size={14} />
                  <span>Delete Selected ({selectedStoreIds.size})</span>
                </button>
              </>
            )}
          </div>
        </div>

        {viewMode === 'table' ? (
          <AdminTable
            columns={columns}
            rows={filteredStores}
            loading={loading}
            emptyMessage="No exhibitors or stalls match the current filters."
          />
        ) : (
          <div style={{ padding: '1.25rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: '1rem' }}>
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="admin-card" style={{ padding: '1rem' }}>
                  <span className="skeleton" style={{ width: '70%', height: '1.2rem' }} />
                  <span className="skeleton" style={{ width: '100%', height: '3rem', marginTop: '0.75rem' }} />
                </div>
              ))
            ) : filteredStores.length === 0 ? (
              <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '2rem', color: 'var(--admin-text-muted)' }}>
                No exhibitors or stalls match the current filters.
              </div>
            ) : (
              filteredStores.map((st) => (
                <div key={st.id} className="admin-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.6rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                      {st.logo_url ? (
                        <img src={st.logo_url} alt={st.name} style={{ width: 40, height: 40, borderRadius: '0.5rem', objectFit: 'cover', flexShrink: 0 }} />
                      ) : (
                        <div style={{ width: 40, height: 40, borderRadius: '0.5rem', background: 'var(--admin-surface-subtle)', border: '1px solid var(--admin-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, flexShrink: 0 }}>
                          {st.name[0]}
                        </div>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--admin-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {st.name}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--admin-text-muted)' }}>
                          Floor {st.floor || '1'} · {st.categories?.name || 'Uncategorized'}
                        </div>
                      </div>
                    </div>
                    <span className={`admin-badge ${st.is_active ? 'admin-badge-green' : 'admin-badge-slate'}`}>
                      {st.is_active ? 'Active' : 'Hidden'}
                    </span>
                  </div>

                  {st.description && (
                    <p style={{ fontSize: '0.8rem', color: 'var(--admin-text-secondary)', margin: 0, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {st.description}
                    </p>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', marginTop: 'auto', paddingTop: '0.65rem', borderTop: '1px solid var(--admin-border)' }}>
                    <span style={{ fontSize: '0.74rem', color: 'var(--admin-text-muted)' }}>
                      {formatStoreHours(st.opening_time, st.closing_time)}
                    </span>
                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      <button type="button" className="btn btn-ghost btn-sm btn-icon" onClick={() => setInspectedStore(st)} title="Inspect">
                        <Eye size={14} />
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm btn-icon" onClick={() => handleOpenQrCode(st)} title="QR Code">
                        <QrCode size={14} />
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm btn-icon" onClick={() => handleOpenEdit(st)} title="Edit">
                        <Edit2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* Exhibitor Inspector Drawer */}
      {inspectedStore && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.35)',
            zIndex: 10500,
            display: 'flex',
            justifyContent: 'flex-end',
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setInspectedStore(null); }}
        >
          <aside
            style={{
              width: '100%',
              maxWidth: 420,
              background: 'var(--admin-surface)',
              height: '100%',
              borderLeft: '1px solid var(--admin-border)',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '-12px 0 32px rgba(15, 23, 42, 0.12)',
            }}
          >
            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--admin-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>Exhibitor Profile</span>
              <button type="button" className="modal-close" onClick={() => setInspectedStore(null)} aria-label="Close drawer">
                <X size={18} />
              </button>
            </div>
            <div style={{ padding: '1.25rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                {inspectedStore.logo_url ? (
                  <img src={inspectedStore.logo_url} alt={inspectedStore.name} style={{ width: 56, height: 56, borderRadius: '0.75rem', objectFit: 'cover' }} />
                ) : (
                  <div style={{ width: 56, height: 56, borderRadius: '0.75rem', background: 'var(--admin-surface-subtle)', border: '1px solid var(--admin-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '1.2rem' }}>
                    {inspectedStore.name[0]}
                  </div>
                )}
                <div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>{inspectedStore.name}</h3>
                  <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.3rem', flexWrap: 'wrap' }}>
                    <span className={`admin-badge ${inspectedStore.is_active ? 'admin-badge-green' : 'admin-badge-slate'}`}>
                      {inspectedStore.is_active ? 'Visible' : 'Hidden'}
                    </span>
                    {inspectedStore.categories?.name && (
                      <span className="admin-badge admin-badge-blue">{inspectedStore.categories.name}</span>
                    )}
                  </div>
                </div>
              </div>

              {inspectedStore.description && (
                <p style={{ fontSize: '0.85rem', color: 'var(--admin-text-secondary)', lineHeight: 1.55, margin: 0 }}>
                  {inspectedStore.description}
                </p>
              )}

              <div className="admin-card" style={{ padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.55rem', background: 'var(--admin-surface-subtle)' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--admin-text-secondary)' }}>
                  <strong>Floor:</strong> {inspectedStore.floor || '1'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--admin-text-secondary)' }}>
                  <strong>Hours:</strong> {formatStoreHours(inspectedStore.opening_time, inspectedStore.closing_time)}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--admin-text-secondary)' }}>
                  <strong>Coordinates:</strong> {inspectedStore.latitude?.toFixed(6) ?? '—'}, {inspectedStore.longitude?.toFixed(6) ?? '—'}
                </div>
                {inspectedStore.phone && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--admin-text-secondary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Phone size={13} /> {inspectedStore.phone}
                  </div>
                )}
                {inspectedStore.email && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--admin-text-secondary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Mail size={13} /> {inspectedStore.email}
                  </div>
                )}
                {inspectedStore.website && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--admin-text-secondary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Globe size={13} /> {inspectedStore.website}
                  </div>
                )}
              </div>
            </div>
            <div style={{ padding: '1rem 1.25rem', borderTop: '1px solid var(--admin-border)', display: 'flex', flexWrap: 'wrap', gap: '0.5rem', background: 'var(--admin-surface-subtle)' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => handleToggleStoreActive(inspectedStore)}
              >
                {inspectedStore.is_active ? 'Hide from Visitors' : 'Publish to Visitors'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => handleOpenQrCode(inspectedStore)}
              >
                <QrCode size={14} /> QR Code
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ marginLeft: 'auto' }}
                onClick={() => {
                  const target = inspectedStore;
                  setInspectedStore(null);
                  handleOpenEdit(target);
                }}
              >
                <Edit2 size={14} /> Edit Full Profile
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Add / Edit Form Modal */}
      {isFormModalOpen && currentStore && (
        <AdminModal
          title={currentStore.id ? 'Edit Store & Profile' : 'Add Store / Booth'}
          onClose={() => setIsFormModalOpen(false)}
          maxWidth={600}
        >
          {/* Sub-tabs if editing an existing store */}
          {currentStore.id && (
            <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid var(--color-border)', marginBottom: '1.25rem', paddingBottom: '0.5rem' }}>
              <button
                type="button"
                className={`btn btn-sm ${activeModalTab === 'details' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setActiveModalTab('details')}
              >
                Store Profile
              </button>
              <button
                type="button"
                className={`btn btn-sm ${activeModalTab === 'promotions' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setActiveModalTab('promotions')}
              >
                <Gift size={14} /> Promotions ({promotions.length})
              </button>
            </div>
          )}

          {activeModalTab === 'details' && (
            <form onSubmit={handleFormSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {formError && (
                <div className="alert alert-error">
                  <span>{formError}</span>
                </div>
              )}

              <div className="form-group">
                <label className="form-label" htmlFor="store-name">Store Name *</label>
                <input
                  id="store-name"
                  type="text"
                  className="form-input"
                  required
                  value={currentStore.name || ''}
                  onChange={(e) => setCurrentStore({ ...currentStore, name: e.target.value })}
                  placeholder="Shop or Booth Name"
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="store-desc">Description</label>
                <textarea
                  id="store-desc"
                  className="form-textarea"
                  value={currentStore.description || ''}
                  onChange={(e) => setCurrentStore({ ...currentStore, description: e.target.value })}
                  placeholder="Describe what this booth sells or does..."
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="store-cat">Category</label>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <select
                    id="store-cat"
                    className="form-select"
                    style={{ flex: 1, minWidth: 0 }}
                    value={currentStore.category_id || ''}
                    onChange={(e) => setCurrentStore({ ...currentStore, category_id: e.target.value })}
                  >
                    <option value="">Select Category</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={`btn btn-sm ${showInlineCatForm ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => {
                      setShowInlineCatForm((prev) => !prev);
                      setInlineCatError('');
                    }}
                    style={{
                      flexShrink: 0,
                      height: '38px',
                      whiteSpace: 'nowrap',
                      border: showInlineCatForm ? 'none' : '1px solid #D6D3CB',
                      background: showInlineCatForm ? '#111111' : '#FAF9F6',
                    }}
                  >
                    <Plus size={14} />
                    <span>{showInlineCatForm ? 'Cancel' : 'New Category'}</span>
                  </button>
                </div>

                {showInlineCatForm && (
                  <div
                    style={{
                      marginTop: '0.6rem',
                      padding: '0.75rem',
                      borderRadius: '10px',
                      border: '1px solid #D6D3CB',
                      background: '#FAF9F6',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.55rem',
                    }}
                  >
                    <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#111111', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Create &amp; Assign Category
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="e.g. Robotics, Food & Beverage, Hardware..."
                        value={inlineCatName}
                        onChange={(e) => setInlineCatName(e.target.value)}
                        style={{ flex: 1, minWidth: '180px' }}
                      />
                      <label
                        title="Category color"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          padding: '0 0.5rem',
                          height: '38px',
                          borderRadius: '8px',
                          border: '1px solid #D6D3CB',
                          background: '#fff',
                          fontSize: '0.78rem',
                          color: '#57534E',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="color"
                          value={inlineCatColor}
                          onChange={(e) => setInlineCatColor(e.target.value)}
                          style={{ width: 22, height: 22, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                        />
                        <span>Color</span>
                      </label>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={handleCreateInlineCategory}
                        disabled={savingInlineCat || !inlineCatName.trim()}
                        style={{ height: '38px' }}
                      >
                        <Check size={14} />
                        <span>{savingInlineCat ? 'Creating...' : 'Create & Select'}</span>
                      </button>
                    </div>
                    {inlineCatError && (
                      <span style={{ fontSize: '0.76rem', color: '#DC2626' }}>{inlineCatError}</span>
                    )}
                  </div>
                )}
              </div>

              {profile?.role === 'admin' && (
                <div className="form-group">
                  <label className="form-label" htmlFor="store-admin">Store Administrator</label>
                  <select
                    id="store-admin"
                    className="form-select"
                    value={currentStore.store_admin_id || ''}
                    onChange={(e) => setCurrentStore({ ...currentStore, store_admin_id: e.target.value || null })}
                  >
                    <option value="">Unassigned / None</option>
                    {storeAdmins.map((adm) => (
                      <option key={adm.id} value={adm.id}>
                        {adm.name || 'Unnamed'} ({adm.email || 'No email'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* ── Building Block & Floor Assignment ────────────────── */}
              {currentStore && (
                <div
                  className="form-group"
                  style={{
                    background: 'rgba(6, 182, 212, 0.06)',
                    border: '1px solid rgba(6, 182, 212, 0.3)',
                    borderRadius: '12px',
                    padding: '1rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.35rem' }}>
                    <Building2 size={16} color="var(--color-accent)" />
                    <label className="form-label" style={{ color: 'var(--color-accent)', fontWeight: 800, margin: 0, fontSize: '0.9rem' }}>
                      Building Block & Floor Assignment
                    </label>
                  </div>
                  <p style={{ fontSize: '0.78rem', color: 'var(--color-muted)', margin: '0 0 0.85rem 0', lineHeight: 1.4 }}>
                    Select which exhibition building block this stall belongs to and which floor it is on. 
                    <strong> On the map, only the building blocks are marked</strong>, while in the stall directory, visitors see all stalls grouped under their respective blocks.
                  </p>

                  <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '0.85rem' }}>
                    {/* Block selector */}
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontSize: '0.78rem' }}>
                        Exhibition Building / Block
                      </label>
                      <select
                        className="form-select"
                        value={(() => {
                          const blk = matchStoreToBlock(currentStore, realBlocks);
                          return blk ? blk.id : (currentStore?.block_node_id || '');
                        })()}
                        onChange={(e) => {
                          const val = e.target.value;
                          const selectedBlk = realBlocks.find((b) => b.id === val);
                          if (selectedBlk) {
                            const blkFloors = selectedBlk.floors && selectedBlk.floors.length > 0
                              ? selectedBlk.floors
                              : getBlockFloorOptions(selectedBlk);
                            const parsed = parseBlockAndFloor(currentStore.floor);
                            const nextFloor = blkFloors.includes(parsed.floorLevel)
                              ? parsed.floorLevel
                              : blkFloors[0] || 'Ground Floor';

                            setCurrentStore({
                              ...currentStore,
                              block_node_id: selectedBlk.id,  // ← direct block link
                              floor: formatBlockAndFloor(selectedBlk.name, nextFloor),
                              latitude: selectedBlk.latitude,
                              longitude: selectedBlk.longitude,
                            });
                          } else {
                            const parsed = parseBlockAndFloor(currentStore.floor);
                            setCurrentStore({
                              ...currentStore,
                              block_node_id: null,
                              floor: parsed.floorLevel || 'Ground Floor',
                            });
                          }
                        }}
                        style={{ fontWeight: 600 }}
                      >
                        <option value="">{realBlocks.length === 0 ? 'No Blocks Added Yet (Add in Blocks Tab or KML)' : 'Select a Building Block...'}</option>
                        {realBlocks.map((blk) => (
                          <option key={blk.id} value={blk.id}>
                            {blk.name} ({blk.floors?.length || 1} Floors)
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Floor selector (Dynamic based on selected block) */}
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontSize: '0.78rem' }}>
                        Floor / Level
                      </label>
                      {(() => {
                        const matchedBlk = matchStoreToBlock(currentStore, realBlocks);
                        const availableFloors = matchedBlk
                          ? (matchedBlk.floors && matchedBlk.floors.length > 0 ? matchedBlk.floors : getBlockFloorOptions(matchedBlk))
                          : ['Ground Floor', '1st Floor', '2nd Floor', '3rd Floor'];
                        const currentParsed = parseBlockAndFloor(currentStore.floor);
                        const currentFloorLevel = currentParsed.floorLevel || availableFloors[0] || 'Ground Floor';

                        return (
                          <select
                            className="form-select"
                            value={currentFloorLevel}
                            onChange={(e) => {
                              const blkName = matchedBlk ? matchedBlk.name : currentParsed.blockName;
                              setCurrentStore({
                                ...currentStore,
                                floor: formatBlockAndFloor(blkName, e.target.value),
                              });
                            }}
                            style={{ fontWeight: 600 }}
                          >
                            {availableFloors.map((fl) => (
                              <option key={fl} value={fl}>
                                {fl}
                              </option>
                            ))}
                            {!availableFloors.includes(currentFloorLevel) && currentFloorLevel && (
                              <option value={currentFloorLevel}>
                                {currentFloorLevel} (Custom)
                              </option>
                            )}
                          </select>
                        );
                      })()}
                    </div>
                  </div>

                  {currentStore.latitude ? (
                    <div style={{ fontSize: '0.74rem', color: 'var(--color-muted)', marginTop: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Check size={14} color="#22c55e" />
                      <span>
                        Map Coordinates: <strong>{currentStore.latitude.toFixed(6)}, {currentStore.longitude?.toFixed(6)}</strong> (Aligned to Building Block)
                      </span>
                    </div>
                  ) : null}
                </div>
              )}

              {/* Operating Hours */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="store-open">Opening Time</label>
                  <input
                    id="store-open"
                    type="time"
                    className="form-input"
                    value={currentStore.opening_time || ''}
                    onChange={(e) => setCurrentStore({ ...currentStore, opening_time: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="store-close">Closing Time</label>
                  <input
                    id="store-close"
                    type="time"
                    className="form-input"
                    value={currentStore.closing_time || ''}
                    onChange={(e) => setCurrentStore({ ...currentStore, closing_time: e.target.value })}
                  />
                </div>
              </div>

              {/* Coordinates */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="store-lat">Latitude</label>
                  <input
                    id="store-lat"
                    type="number"
                    step="any"
                    className="form-input"
                    value={currentStore.latitude ?? ''}
                    onChange={(e) => setCurrentStore({ ...currentStore, latitude: Number(e.target.value) })}
                    placeholder="e.g. 6.9271"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="store-lng">Longitude</label>
                  <input
                    id="store-lng"
                    type="number"
                    step="any"
                    className="form-input"
                    value={currentStore.longitude ?? ''}
                    onChange={(e) => setCurrentStore({ ...currentStore, longitude: Number(e.target.value) })}
                    placeholder="e.g. 79.8612"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Position Picker</label>
                <div style={{ width: '100%', minHeight: '260px' }}>
                  <FormMapPicker
                    latitude={currentStore.latitude || 0}
                    longitude={currentStore.longitude || 0}
                    onChange={(lat, lng) => setCurrentStore({ ...currentStore, latitude: lat, longitude: lng })}
                  />
                </div>
              </div>

              {/* Contacts */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="store-phone">Phone</label>
                  <input
                    id="store-phone"
                    type="tel"
                    className="form-input"
                    value={currentStore.phone || ''}
                    onChange={(e) => setCurrentStore({ ...currentStore, phone: e.target.value })}
                    placeholder="+9471..."
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="store-email">Email</label>
                  <input
                    id="store-email"
                    type="email"
                    className="form-input"
                    value={currentStore.email || ''}
                    onChange={(e) => setCurrentStore({ ...currentStore, email: e.target.value })}
                    placeholder="exhibitor@brand.com"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="store-web">Website</label>
                  <input
                    id="store-web"
                    type="text"
                    className="form-input"
                    value={currentStore.website || ''}
                    onChange={(e) => setCurrentStore({ ...currentStore, website: e.target.value })}
                    placeholder="brand.com"
                  />
                </div>
              </div>

              {/* Store Logo file upload & manual input */}
              <div className="form-group">
                <label className="form-label">Store Logo / Brand Icon</label>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                  {currentStore.logo_url ? (
                    <img
                      src={currentStore.logo_url}
                      alt="Logo Preview"
                      style={{ width: 48, height: 48, borderRadius: '8px', objectFit: 'cover', border: '1px solid var(--color-border)' }}
                    />
                  ) : (
                    <div style={{ width: 48, height: 48, borderRadius: '8px', background: 'var(--color-surface2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <ImageIcon size={20} color="var(--color-muted)" />
                    </div>
                  )}
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          setSubmitting(true);
                          const url = await uploadImage(file);
                          setCurrentStore((prev) => prev ? { ...prev, logo_url: url } : null);
                        } catch (err: unknown) {
                          alert('Upload failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
                        } finally {
                          setSubmitting(false);
                        }
                      }}
                      className="form-input"
                      style={{ fontSize: '0.85rem', padding: '0.4rem 0.65rem' }}
                    />
                    <input
                      type="url"
                      placeholder="Or enter logo URL manually..."
                      className="form-input"
                      value={currentStore.logo_url || ''}
                      onChange={(e) => setCurrentStore({ ...currentStore, logo_url: e.target.value })}
                      style={{ fontSize: '0.85rem', padding: '0.4rem 0.65rem' }}
                    />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '2rem', marginTop: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <label className="toggle-switch">
                    <input
                      type="checkbox"
                      checked={!!currentStore.is_active}
                      onChange={(e) => setCurrentStore({ ...currentStore, is_active: e.target.checked })}
                    />
                    <span className="toggle-track" />
                  </label>
                  <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>Active / Visible</span>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setIsFormModalOpen(false)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting}
                >
                  {submitting ? <span className="spinner" /> : <Check size={16} />}
                  Save
                </button>
              </div>
            </form>
          )}

          {activeModalTab === 'promotions' && currentStore.id && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Add / Edit Promotion Form */}
              <div className="glass" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <h3 style={{ fontSize: '0.85rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-warning)' }}>
                  {editingPromoId ? 'Edit Promotion / Discount' : 'New Promotion / Discount'}
                </h3>

                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Offer Title (e.g. 20% OFF Electronics)"
                    value={promoTitle}
                    onChange={(e) => setPromoTitle(e.target.value)}
                  />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Code (e.g. ELEC20)"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                  />
                </div>

                <textarea
                  className="form-textarea"
                  placeholder="Offer details/description..."
                  value={promoDesc}
                  onChange={(e) => setPromoDesc(e.target.value)}
                  style={{ minHeight: '60px' }}
                />

                {/* Promo Banner / Flyer upload */}
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.65rem' }}>Promo Banner / Flyer Image</label>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    {promoBanner && (
                      <img
                        src={promoBanner}
                        alt="Promo Preview"
                        style={{ width: 60, height: 40, borderRadius: '4px', objectFit: 'cover', border: '1px solid var(--color-border)' }}
                      />
                    )}
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            setSubmitting(true);
                            const url = await uploadImage(file);
                            setPromoBanner(url);
                          } catch (err: unknown) {
                            alert('Upload failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
                          } finally {
                            setSubmitting(false);
                          }
                        }}
                        className="form-input"
                        style={{ fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
                      />
                      <input
                        type="url"
                        className="form-input"
                        placeholder="Or enter banner URL manually..."
                        value={promoBanner}
                        onChange={(e) => setPromoBanner(e.target.value)}
                        style={{ fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
                      />
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.65rem' }}>Start Date</label>
                    <input type="date" className="form-input" value={promoStart} onChange={(e) => setPromoStart(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.65rem' }}>End Date</label>
                    <input type="date" className="form-input" value={promoEnd} onChange={(e) => setPromoEnd(e.target.value)} />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                  {editingPromoId && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleCancelEditPromotion}
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleSavePromotion}
                    disabled={!promoTitle.trim()}
                  >
                    {editingPromoId ? 'Update Deal' : 'Create Deal'}
                  </button>
                </div>
              </div>

              {/* Promotions List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '250px', overflowY: 'auto' }}>
                {promotions.length === 0 ? (
                  <p style={{ color: 'var(--color-muted)', fontSize: '0.875rem', textAlign: 'center', padding: '2rem' }}>
                    No active deals running yet.
                  </p>
                ) : (
                  promotions.map((promo) => (
                    <div
                      key={promo.id}
                      style={{
                        padding: '0.75rem 1rem',
                        background: 'rgba(255,255,255,0.02)',
                        border: '1px dashed var(--color-border)',
                        borderRadius: '6px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <div>
                        <h4 style={{ fontSize: '0.9rem', fontWeight: 700 }}>{promo.title}</h4>
                        {promo.discount_code && <span style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: 'var(--color-warning)' }}>Code: {promo.discount_code}</span>}
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm btn-icon"
                          onClick={() => handleStartEditPromotion(promo)}
                          title="Edit promotion"
                        >
                          <Edit2 size={12} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm btn-icon"
                          onClick={() => handleDeletePromotion(promo.id)}
                          title="Delete promotion"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </AdminModal>
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && currentStore && (
        <AdminModal
          title="Confirm Delete"
          onClose={() => setIsDeleteModalOpen(false)}
          maxWidth={400}
        >
          <div style={{ textAlign: 'center' }}>
            <div className="confirm-icon">
              <Trash2 size={24} color="var(--color-danger)" />
            </div>
            <h3 style={{ marginBottom: '0.5rem', fontWeight: 700 }}>Delete Store?</h3>
            <p style={{ color: 'var(--color-muted)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
              Are you sure you want to delete <strong>{currentStore.name}</strong>? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
              <button
                className="btn btn-ghost"
                onClick={() => setIsDeleteModalOpen(false)}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={handleDeleteConfirm}
                disabled={submitting}
              >
                {submitting ? <span className="spinner" /> : <Trash2 size={16} />}
                Delete
              </button>
            </div>
          </div>
        </AdminModal>
      )}

      {/* Bulk Delete Modal */}
      {isBulkDeleteModalOpen && (
        <AdminModal
          title="Confirm Bulk Delete"
          onClose={() => setIsBulkDeleteModalOpen(false)}
          maxWidth={420}
        >
          <div style={{ textAlign: 'center' }}>
            <div className="confirm-icon">
              <Trash2 size={24} color="var(--color-danger)" />
            </div>
            <h3 style={{ marginBottom: '0.5rem', fontWeight: 700 }}>Delete {selectedStoreIds.size} Stores?</h3>
            <p style={{ color: 'var(--color-muted)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
              Are you sure you want to delete <strong>{selectedStoreIds.size}</strong> selected store(s)? This will also remove any linked map navigation nodes, gallery photos, and promotions.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setIsBulkDeleteModalOpen(false)}
                disabled={isBulkDeleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={executeBulkDeleteStores}
                disabled={isBulkDeleting}
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
              >
                {isBulkDeleting ? <span className="spinner" /> : <Trash2 size={16} />}
                Delete {selectedStoreIds.size} Stores
              </button>
            </div>
          </div>
        </AdminModal>
      )}

      {/* QR Code Modal */}
      <QrCodeModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        target={qrTarget}
      />

      {/* KML Import Modal */}
      <KmlImportModal
        isOpen={isKmlModalOpen}
        onClose={() => setIsKmlModalOpen(false)}
        existingNodes={existingNodes}
        existingStores={stores}
        onSuccess={() => {
          fetchStores();
          loadDependencies();
        }}
      />

      {/* Manage Categories Modal */}
      {isCategoriesModalOpen && (
      <AdminModal
        onClose={() => setIsCategoriesModalOpen(false)}
        title="Manage Categories"
        maxWidth={560}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <form
            onSubmit={handleSaveCategoryFromModal}
            style={{
              display: 'flex',
              gap: '0.5rem',
              alignItems: 'center',
              flexWrap: 'wrap',
              padding: '0.75rem',
              borderRadius: '8px',
              border: '1px solid #D6D3CB',
              background: '#FAF9F6',
            }}
          >
            <input
              type="text"
              className="form-input"
              placeholder={editingCatId ? 'Update category name...' : 'New category name...'}
              value={catFormName}
              onChange={(e) => setCatFormName(e.target.value)}
              style={{ flex: 1, minWidth: '180px' }}
              required
            />
            <input
              type="color"
              value={catFormColor}
              onChange={(e) => setCatFormColor(e.target.value)}
              title="Category color"
              style={{ width: 38, height: 38, padding: 2, borderRadius: 6, border: '1px solid #D6D3CB', background: '#fff', cursor: 'pointer' }}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingCat}>
              <Check size={14} />
              {savingCat ? 'Saving...' : editingCatId ? 'Save' : 'Add'}
            </button>
            {editingCatId && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setEditingCatId(null);
                  setCatFormName('');
                  setCatFormColor('#6366f1');
                  setCatFormError('');
                }}
              >
                Cancel
              </button>
            )}
          </form>

          {catFormError && (
            <div style={{ fontSize: '0.82rem', color: '#DC2626' }}>{catFormError}</div>
          )}

          {categories.length === 0 ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--admin-text-muted)', fontSize: '0.86rem' }}>
              No categories created for this exhibition yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: '320px', overflowY: 'auto' }}>
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #E5E7EB',
                    background: '#fff',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <span
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: '4px',
                        background: cat.color || '#6366f1',
                        display: 'inline-block',
                        flexShrink: 0,
                      }}
                    />
                    <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>{cat.name}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      title="Edit category"
                      onClick={() => {
                        setEditingCatId(cat.id);
                        setCatFormName(cat.name);
                        setCatFormColor(cat.color || '#6366f1');
                        setCatFormError('');
                      }}
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      title="Delete category"
                      style={{ color: '#DC2626' }}
                      onClick={() => handleDeleteCategoryFromModal(cat)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </AdminModal>
      )}
    </main>
  );
}
