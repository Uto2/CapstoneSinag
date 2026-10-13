import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  // Main shop artwork and the grid placed inside it.
  screen: { flex: 1, backgroundColor: '#FFC36F' },
  viewport: { flex: 1, marginBottom: 78, alignItems: 'center', justifyContent: 'center' },
  background: { backgroundColor: 'transparent', alignSelf: 'center' },
  artSlice: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  content: { position: 'absolute', left: '12%', right: '12%', backgroundColor: 'transparent' },
  shelf: { flex: 1, paddingHorizontal: 3, paddingTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },

  // Category tabs.
  tabsWrap: {
    position: 'absolute', left: '12%', width: '76%', padding: 4,
    backgroundColor: '#D98232', borderWidth: 2, borderTopColor: '#FFCA75',
    borderLeftColor: '#EEA14F', borderRightColor: '#A94D1E', borderBottomColor: '#873817',
    borderRadius: 13, shadowColor: '#6A2E17', shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3, shadowRadius: 3, elevation: 4,
  },
  tabs: { flexDirection: 'row', gap: 3 },
  tab: { flex: 1, height: 36, paddingHorizontal: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  activeTab: { backgroundColor: '#FFF3C7', borderWidth: 1, borderColor: '#FFD37B' },
  tabText: { color: '#744519', fontSize: 10, fontWeight: '900', textAlign: 'center' },
  activeTabText: { color: '#553A18' },
  tabUnderline: { position: 'absolute', bottom: 2, width: 20, height: 3, borderRadius: 2, backgroundColor: '#EE813C' },

  // Clean standard cards matching the mockup.
  card: {
    width: '31.5%', height: 160, marginBottom: 12, // Larger cards
    backgroundColor: '#FFF7E8',
    borderRadius: 10,
    borderWidth: 1, borderColor: '#D7A574',
    borderBottomWidth: 5, borderBottomColor: '#C68750', // 3D shadow effect
    overflow: 'hidden',
  },
  previewWrapper: {
    width: '100%', height: '48%',
    backgroundColor: '#FFF7E8',
    borderBottomWidth: 1, borderBottomColor: '#E8D4BE',
  },
  preview: {
    flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden',
  },
  bannerPreview: {
    backgroundColor: '#FFF7E8',
  },
  iconPreviewContainer: {
    backgroundColor: '#F5B759', // Orange background for icons
  },
  bannerImage: { width: '100%', height: '100%' },
  iconPreview: {
    width: 24, height: 24, borderRadius: 8, borderWidth: 2,
    borderColor: '#FFE9A8', backgroundColor: '#F5A514',
    alignItems: 'center', justifyContent: 'center',
  },
  cardBody: {
    flex: 1, width: '100%', paddingHorizontal: 4, paddingTop: 4, paddingBottom: 6,
    alignItems: 'center', justifyContent: 'space-between',
  },
  itemName: {
    color: '#4A331C', fontSize: 11, fontWeight: '800', textAlign: 'center',
    lineHeight: 13, width: '100%',
  },
  itemType: {
    color: '#A97C50', fontSize: 9, fontWeight: '700', textAlign: 'center',
  },
  buyButton: {
    width: '90%', height: 24, borderRadius: 6,
    backgroundColor: '#F26F2D',
    flexDirection: 'row', gap: 2, alignItems: 'center', justifyContent: 'center',
  },
  disabledButton: { backgroundColor: '#E0D4C3' },
  buyButtonText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  disabledText: { color: '#8A7B68' },

  // Loading placeholders use the same card spacing as real products.
  skeletonCard: {
    width: '31.5%', height: 160, marginBottom: 12,
    backgroundColor: '#FFF7E8', borderRadius: 10,
    borderWidth: 1, borderColor: '#D7A574', borderBottomWidth: 5, borderBottomColor: '#C68750',
    overflow: 'hidden',
  },
  skeletonIcon: {
    width: 24, height: 24, borderRadius: 8, borderWidth: 2,
    borderColor: '#FFE9A8', backgroundColor: '#F5A514',
    alignItems: 'center', justifyContent: 'center',
  },
  skeletonFrame: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 3,
    borderColor: '#FFE9A8', backgroundColor: '#F5A514',
  },
  skeletonName: { width: '85%', height: 12, marginTop: 4, borderRadius: 4, backgroundColor: '#E8D4BE' },
  skeletonName2: { width: '60%', height: 10, marginTop: 4, borderRadius: 4, backgroundColor: '#E8D4BE' },
  skeletonButton: { width: '90%', height: 24, marginTop: 'auto', borderRadius: 6, backgroundColor: '#E0D4C3' },

  // Page controls sit on the shop counter below the item grid.
  pagination: {
    position: 'absolute', bottom: -50, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9,
  },
  pageButton: {
    width: 34, height: 28, borderRadius: 9, backgroundColor: '#F57431',
    borderWidth: 2, borderColor: '#FFB369', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#7A3516', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.24, shadowRadius: 2, elevation: 2,
  },
  pageButtonDisabled: { backgroundColor: '#E8DDD0', borderColor: '#D8C8B6', shadowOpacity: 0, elevation: 0 },
  pageLabel: {
    minWidth: 80, height: 27, paddingHorizontal: 8, borderRadius: 14,
    backgroundColor: '#FFF8DD', borderWidth: 1, borderColor: '#E8C574',
    alignItems: 'center', justifyContent: 'center',
  },
  pageLabelText: { color: '#7A4A19', fontSize: 10, fontWeight: '900' },

  // Empty and error states.
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  message: { color: '#8A572D', textAlign: 'center', marginTop: 10, fontWeight: '700' },

  // Item preview dialog.
  modalBackdrop: {
    flex: 1, backgroundColor: 'rgba(48, 27, 10, 0.6)',
    justifyContent: 'center', alignItems: 'center', padding: 24,
  },
  modalCard: {
    width: '100%', maxWidth: 380, maxHeight: '90%', backgroundColor: 'transparent',
    overflow: 'hidden', padding: 10,
  },
  modalClose: { alignSelf: 'flex-end', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  modalContent: { paddingHorizontal: 20, paddingBottom: 24, gap: 12, alignItems: 'center' },
  modalHeading: { fontSize: 14, fontWeight: '800', color: '#9A6C32' },
  modalPreview: {
    width: '100%', minHeight: 160, borderRadius: 14, overflow: 'hidden',
    backgroundColor: '#F4D591', alignItems: 'center', justifyContent: 'center',
  },
  modalName: { fontSize: 22, fontWeight: '900', color: '#553A18', textAlign: 'center' },
  modalType: { fontSize: 13, color: '#9A6C32', textAlign: 'center' },
  modalBuy: {
    width: '100%', minHeight: 48, padding: 12, borderRadius: 12,
    backgroundColor: '#F57431', alignItems: 'center', justifyContent: 'center',
  },
  modalBuyText: { fontSize: 17, fontWeight: '900', color: '#FFFFFF' },
});
