import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Disc, Search } from 'lucide-react';
import type { ImageSummary } from '@docker-universe/shared';
import { formatBytes } from '@docker-universe/shared';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { apiRequest } from '@/lib/api';

export function ImagesPage(): React.ReactElement {
  const [search, setSearch] = React.useState('');

  const imagesQuery = useQuery({
    queryKey: ['images'],
    queryFn: () => apiRequest<{ images: ImageSummary[] }>('/images'),
  });

  const images = (imagesQuery.data?.images ?? []).filter((img) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      img.repoTags.some((t) => t.toLowerCase().includes(q)) ||
      img.shortId.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Docker Images</h1>
          <p className="text-sm text-slate-400">
            Local container images discovered on the Docker host.
          </p>
        </div>

        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter tag or image ID..."
            className="pl-9"
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-sky-500/15 bg-slate-950/50 text-xs uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Repository &amp; Tags</th>
                <th className="px-4 py-3">Image ID</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">In Use</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {imagesQuery.isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                    Loading images...
                  </td>
                </tr>
              ) : (
                images.map((img) => (
                  <tr key={img.id} className="hover:bg-slate-900/50">
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Disc className="h-4 w-4 text-amber-300 shrink-0" />
                        {img.repoTags.map((tag) => (
                          <span key={tag} className="font-mono text-xs text-sky-200">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">{img.shortId}</td>
                    <td className="px-4 py-3 font-mono text-xs text-amber-300">
                      {formatBytes(img.sizeBytes)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={img.containersUsing > 0 ? 'success' : 'muted'}>
                        {img.containersUsing} container{img.containersUsing === 1 ? '' : 's'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      {new Date(img.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
