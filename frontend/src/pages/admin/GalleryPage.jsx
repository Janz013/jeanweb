import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import useUrlFilters from '../../hooks/useUrlFilters'
import { AdminHeader, Panel } from '../../components/admin/ui'
import FilterBar from '../../components/admin/FilterBar'
import FilterSelect from '../../components/admin/FilterSelect'
import ImageTile from '../../components/admin/ImageTile'
import { EmptyState, ErrorState, Loading } from '../../components/ui/States'

/** Every tour and destination photo in one place. Uploads happen on each tour/destination page. */
export default function GalleryPage() {
  usePageTitle('Gallery')
  const [filters, setFilters] = useUrlFilters(['destinationId', 'tourPackageId', 'showInGallery'])
  const { data: destinations } = useApi('/admin/destinations', { limit: 100 })
  const { data: tours } = useApi('/admin/tours', { limit: 100 })
  const { data, loading, error, reload } = useApi('/admin/gallery', filters)
  return (
    <>
      <AdminHeader title="Gallery" subtitle="Photos marked “Show on the Gallery page” appear on the public Gallery. To upload, open a tour or destination." />
      <Panel padded={false}>
        <FilterBar activeCount={['destinationId', 'tourPackageId', 'showInGallery'].filter((k) => filters[k]).length} onClear={() => setFilters({ destinationId: '', tourPackageId: '', showInGallery: '' })}>
          <FilterSelect label="Destination" value={filters.destinationId} onChange={(destinationId) => setFilters({ destinationId, tourPackageId: '' })} options={(destinations ?? []).map((d) => ({ value: String(d.id), label: d.name }))} />
          <FilterSelect label="Tour" value={filters.tourPackageId} onChange={(tourPackageId) => setFilters({ tourPackageId, destinationId: '' })} options={(tours ?? []).map((t) => ({ value: String(t.id), label: t.title }))} />
          <FilterSelect
            label="Shown"
            value={filters.showInGallery}
            onChange={(showInGallery) => setFilters({ showInGallery })}
            options={[
              { value: 'true', label: 'On the Gallery page' },
              { value: 'false', label: 'Hidden from the Gallery page' },
            ]}
          />
        </FilterBar>
        <div className="p-4">
          {loading ? (
            <Loading />
          ) : error ? (
            <ErrorState error={error} onRetry={reload} />
          ) : data?.length === 0 ? (
            <EmptyState title="No photos yet">Open a tour package or destination and use “Add photos”.</EmptyState>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {data.map((img) => (
                <ImageTile key={`${img.type}-${img.id}`} type={img.type} image={img} label={`${img.type === 'tour' ? 'Tour' : 'Destination'}: ${img.parent.name}`} onDeleted={reload} />
              ))}
            </div>
          )}
        </div>
      </Panel>
    </>
  )
}
